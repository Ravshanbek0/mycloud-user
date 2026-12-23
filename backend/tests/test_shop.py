from decimal import Decimal

from django.core.management import call_command
from django.test import override_settings

from apps.billing.models import Invoice, Transaction
from apps.catalog.models import ColocationAddon, OperatingSystem, Plan
from apps.orders.models import Order, OrderService

from .base import BaseAPITest


class CatalogTests(BaseAPITest):
    def test_catalog_is_public_and_shaped_for_frontend(self):
        r = self.client.get("/user-side-services/services-with-tariff-names/?limit=10&offset=0")
        self.assertEqual(r.status_code, 200)
        self.assertIn("results", r.data)
        tariff = r.data["results"][0]["tariffs"][0]
        self.assertTrue({"id", "name", "kind", "rating", "starting_price"} <= set(tariff))

        r = self.client.get("/user-side-services/tariff-with-plans-by-tariff-name/VPS-250/")
        self.assertEqual(r.status_code, 200)
        plan = next(p for p in r.data["plans"] if p["period_months"] == 12)
        self.assertEqual(plan["discounted_monthly_price"], "76500.00")  # 90000 * 0.85
        self.assertEqual(plan["tariff_name"], "VPS-250")
        self.assertEqual(self.client.get("/user-side-services/operating-systems/").status_code, 200)
        self.assertEqual(self.client.get("/user-side-services/active-colocation-addons/").status_code, 200)


class CartTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user())
        self.host_plan = Plan.objects.get(tariff__name="Host-Start", period_months=1)

    def add(self, plan, configs, **extra):
        return self.client.post("/shopping-cart-item/auth-user-cart-item/create/",
                                {"plan": plan.id, "cart": 999, "configs": configs, **extra}, format="json")

    def test_price_cannot_be_tampered(self):
        r = self.add(self.host_plan, {"domain": "example.uz", "plan_details": "1"})
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["configs"]["plan_details"], "25000.00")
        self.assertEqual(r.data["price_per_month"], "25000.00")
        self.assertEqual(r.data["cart"], self.user.cart.id)  # `cart: 999` e'tiborga olinmadi

    def test_invalid_domain_rejected(self):
        r = self.add(self.host_plan, {"domain": "example"})  # frontend kengaytmasiz yuborishi mumkin
        self.assertEqual(r.status_code, 400)

    def test_vps_requires_os_and_windows_license_is_priced(self):
        plan = Plan.objects.get(tariff__name="VPS-250", period_months=1)
        self.assertEqual(self.add(plan, {}).status_code, 400)
        win = OperatingSystem.objects.get(name="Windows Server")
        r = self.add(plan, {"vps": "VPS-250", "vps_os": {"id": win.id, "name": "Windows"}})
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["price_per_month"], "210000.00")

    def test_update_colocation_addon_by_name(self):
        plan = Plan.objects.get(tariff__name="Colocation-1U", period_months=3)
        ip = ColocationAddon.objects.get(name_uz="Qo'shimcha IPv4 manzil")
        item = self.add(plan, {"colocation": "Colocation-1U", "addon": ip.name, "addon_id": ip.id}).data
        ups = ColocationAddon.objects.get(name_uz="UPS zaxira quvvat")
        r = self.client.patch(f"/shopping-cart-item/auth-user-cart-item/{item['id']}/update/",
                              {"plan": plan.id, "configs": {**item["configs"], "addon": ups.name}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["configs"]["addon_id"], ups.id)
        self.assertEqual(Decimal(r.data["price_per_month"]), plan.discounted_monthly_price + ups.monthly_price)

    def test_cannot_touch_other_users_cart_item(self):
        item = self.add(self.host_plan, {"domain": "example.uz"}).data
        self.login(self.make_user(email="other@test.uz"))
        self.assertEqual(self.client.delete(f"/shopping-cart-item/auth-user-cart-item/{item['id']}/delete/").status_code, 404)
        self.assertEqual(self.client.get("/shopping-cart-item/auth-user-cart-items/list/").data["count"], 0)

    def test_cart_summary_and_clear_without_trailing_slash(self):
        self.add(self.host_plan, {"domain": "example.uz"})
        cart = self.client.get("/shopping-cart/auth-user-cart/").data
        self.assertEqual(cart["items_count"], 1)
        self.assertEqual(self.client.post("/shopping-cart/auth-user-cart/clear").status_code, 200)
        self.assertEqual(self.client.get("/shopping-cart/auth-user-cart/").data["items_count"], 0)


class OrderFlowTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user())
        self.plan = Plan.objects.get(tariff__name="Host-Pro", period_months=6)  # 60000*0.9 = 54000/oy

    def fill_cart(self):
        self.client.post("/shopping-cart-item/auth-user-cart-item/create/",
                         {"plan": self.plan.id, "configs": {"domain": "shop.uz"}}, format="json")

    def test_legacy_frontend_flow(self):
        """Cart/index.jsx: order create -> har bir item uchun order-service create -> clear."""
        self.fill_cart()
        items = self.client.get("/shopping-cart-item/auth-user-cart-items/list/").data["results"]
        order = self.client.post("/orders/auth-user-order/create/",
                                 {"payment_method": "click", "reason": "", "notes": ""}, format="json").data
        for item in items:
            r = self.client.post("/order-services/auth-user-order-service/create/",
                                 {"order": order["id"], "plan": item["plan"],
                                  "hosting_config": {"domain": item["configs"]["domain"]}}, format="json")
            self.assertEqual(r.status_code, 201, r.data)
        self.client.post("/shopping-cart/auth-user-cart/clear")

        detail = self.client.get(f"/orders/auth-user-order/with-order-services/{order['id']}").data
        self.assertEqual(detail["total_cost"], "324000.00")  # 54000 * 6
        self.assertEqual(detail["order_services"][0]["plan"]["tariff_name"], "Host-Pro")
        self.assertEqual(Invoice.objects.get(order_id=order["id"]).total, Decimal("324000.00"))

        listing = self.client.get("/order-services/auth-user-order-service/list").data["results"]
        self.assertEqual(listing[0]["user_order_number"], 1)
        svc = self.client.get(f"/order-services/auth-user-order-service/{listing[0]['id']}").data
        self.assertEqual(svc["hosting_config"], {"domain": "shop.uz"})
        self.assertIsNone(svc["vps_config"])

    def test_cannot_add_service_to_foreign_order(self):
        foreign = self.make_user(email="other@test.uz")
        from apps.orders.services import create_order

        order = create_order(foreign, payment_method="click")
        r = self.client.post("/order-services/auth-user-order-service/create/",
                             {"order": order.id, "plan": self.plan.id, "hosting_config": {"domain": "x.uz"}},
                             format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.client.get(f"/orders/auth-user-order/with-order-services/{order.id}").status_code, 404)

    def test_checkout_with_coupon_and_pay_from_balance(self):
        self.fill_cart()
        r = self.client.post("/orders/checkout/", {"payment_method": "balance", "coupon": "welcome10"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["subtotal"], "324000.00")
        self.assertEqual(r.data["total_cost"], "291600.00")
        self.assertEqual(self.client.get("/shopping-cart/auth-user-cart/").data["items_count"], 0)
        invoice_id = r.data["invoice"]["id"]

        r = self.client.post(f"/billing/invoices/{invoice_id}/pay/", {"method": "balance"}, format="json")
        self.assertEqual(r.status_code, 402)

        call_command("topup_balance", self.user.email, "300000", verbosity=0)
        r = self.client.post(f"/billing/invoices/{invoice_id}/pay/", {"method": "balance"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, Decimal("8400.00"))
        svc = OrderService.objects.get(user=self.user)
        self.assertEqual(svc.status, "active")
        self.assertIsNotNone(svc.renewal_date)
        self.assertEqual(Order.objects.get(user=self.user).status, "paid")
        self.assertEqual(Transaction.objects.filter(user=self.user).count(), 2)

        # Ikkinchi marta to'lab bo'lmaydi, faol xizmatni bekor qilib bo'lmaydi
        self.assertEqual(self.client.post(f"/billing/invoices/{invoice_id}/pay/", {"method": "balance"},
                                          format="json").status_code, 409)
        self.assertEqual(self.client.post(f"/order-services/auth-user-order-service/{svc.id}/cancel/").status_code, 409)

        tx = self.client.get("/billing/transactions/?type=outgoing").data["results"]
        self.assertEqual(len(tx), 1)
        summary = self.client.get("/dashboard/summary/").data
        self.assertEqual(summary["orders"]["active"], 1)
        self.assertEqual(summary["invoices"]["paid"], 1)

    def test_cancel_last_pending_service_cancels_order_and_invoice(self):
        self.fill_cart()
        order = self.client.post("/orders/checkout/", {"payment_method": "click"}, format="json").data
        svc_id = order["order_services"][0]["id"]
        r = self.client.post(f"/order-services/auth-user-order-service/{svc_id}/cancel/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Order.objects.get(pk=order["id"]).status, "cancelled")
        self.assertEqual(Invoice.objects.get(order_id=order["id"]).status, "cancelled")

    @override_settings(PAYMENT_DEMO_MODE=False)
    def test_checkout_empty_cart_and_unconfigured_provider(self):
        self.assertEqual(self.client.post("/orders/checkout/", {"payment_method": "click"}, format="json").status_code, 400)
        self.fill_cart()
        order = self.client.post("/orders/checkout/", {"payment_method": "click"}, format="json").data
        r = self.client.post(f"/billing/invoices/{order['invoice']['id']}/pay/", {"method": "click"}, format="json")
        self.assertEqual(r.status_code, 503)

    def test_invalid_coupon(self):
        self.fill_cart()
        r = self.client.post("/orders/checkout/", {"payment_method": "click", "coupon": "NOPE"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.client.get("/shopping-cart/auth-user-cart/").data["items_count"], 1)  # rollback


class SupportTests(BaseAPITest):
    def test_ticket_lifecycle_and_isolation(self):
        from apps.support.models import Department

        self.login(self.make_user())
        dep = Department.objects.first()
        r = self.client.post("/support/tickets/", {"subject": "Sayt ochilmayapti", "department": dep.id,
                                                   "message": "Yordam bering"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        tid = r.data["id"]
        self.assertEqual(self.client.post(f"/support/tickets/{tid}/messages/", {"body": "Qo'shimcha"},
                                          format="json").status_code, 201)
        self.assertEqual(len(self.client.get(f"/support/tickets/{tid}/").data["messages"]), 2)
        self.client.post(f"/support/tickets/{tid}/close/")
        self.assertEqual(self.client.post(f"/support/tickets/{tid}/messages/", {"body": "x"},
                                          format="json").status_code, 409)

        self.login(self.make_user(email="other@test.uz"))
        self.assertEqual(self.client.get(f"/support/tickets/{tid}/").status_code, 404)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/support/announcements/").status_code, 200)
        self.assertEqual(self.client.get("/support/knowledge/articles/?search=SSH").data["count"], 1)
