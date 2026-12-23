from decimal import Decimal

from django.test import override_settings

from urllib.parse import parse_qs, urlparse

from apps.billing import services
from apps.billing.models import Invoice, Transaction
from apps.catalog.models import Plan
from apps.orders.models import OrderService
from apps.core.exceptions import Conflict

from .base import BaseAPITest


@override_settings(PAYMENT_DEMO_MODE=False)
class TopUpTests(BaseAPITest):
    def test_unconfigured_provider_creates_nothing(self):
        self.login(self.make_user())
        r = self.client.post("/billing/top-up/", {"amount": "50000", "method": "click"}, format="json")
        self.assertEqual(r.status_code, 503)
        self.assertIn("message", r.data)
        self.assertFalse(Transaction.objects.exists())

    def test_amount_limits(self):
        self.login(self.make_user())
        r = self.client.post("/billing/top-up/", {"amount": "500", "method": "payme"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/billing/top-up/", {"amount": "50000", "method": "balance"}, format="json")
        self.assertEqual(r.status_code, 400)

    @override_settings(PAYME_MERCHANT_ID="test-merchant")
    def test_pending_deposit_then_confirm(self):
        user = self.login(self.make_user())
        r = self.client.post("/billing/top-up", {"amount": "75000", "method": "payme"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.data["redirect_url"].startswith("https://checkout.paycom.uz/"))

        tx = Transaction.objects.get(pk=r.data["transaction_id"])
        self.assertEqual(tx.status, Transaction.Status.PENDING)
        user.refresh_from_db()
        self.assertEqual(user.balance, 0)  # pul kelmaguncha balans o'zgarmaydi

        # Kutilayotgan to'lov daromadga qo'shilmaydi
        summary = self.client.get("/billing/summary/").data
        self.assertEqual(summary["total_income"], "0.00")

        services.confirm_pending_deposit(tx)
        user.refresh_from_db()
        self.assertEqual(user.balance, Decimal("75000"))
        with self.assertRaises(Conflict):
            services.confirm_pending_deposit(tx)  # ikki marta tasdiqlab bo'lmaydi

        summary = self.client.get("/billing/summary/").data
        self.assertEqual(summary["balance"], "75000.00")
        self.assertEqual(summary["total_income"], "75000.00")
        self.assertEqual(summary["total_expenses"], "0.00")

    def test_summary_is_per_user(self):
        other = self.make_user(email="other@test.uz")
        services.credit_balance(other, Decimal("10000"), provider="admin", description="test")
        self.login(self.make_user())
        summary = self.client.get("/billing/summary/").data
        self.assertEqual(summary["total_income"], "0.00")
        self.assertEqual(self.client.get("/billing/transactions/").data["count"], 0)


@override_settings(PAYMENT_DEMO_MODE=True, FRONTEND_URL="http://front.test")
class DemoCheckoutTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user())

    def session_from(self, redirect_url):
        self.assertTrue(redirect_url.startswith("http://front.test/demo-pay?"))
        return parse_qs(urlparse(redirect_url).query)["session"][0]

    def make_invoice(self):
        plan = Plan.objects.get(tariff__name="Host-Pro", period_months=6)
        self.client.post("/shopping-cart-item/auth-user-cart-item/create/",
                         {"plan": plan.id, "configs": {"domain": "demo.uz"}}, format="json")
        order = self.client.post("/orders/checkout/", {"payment_method": "click"}, format="json").data
        return Invoice.objects.get(pk=order["invoice"]["id"])

    def test_invoice_paid_through_demo_gateway(self):
        invoice = self.make_invoice()
        r = self.client.post(f"/billing/invoices/{invoice.pk}/pay/", {"method": "click"}, format="json")
        session = self.session_from(r.data["redirect_url"])

        info = self.client.get("/billing/demo/checkout/", {"session": session}).data
        self.assertEqual(info["provider_name"], "Click")
        self.assertEqual(info["amount"], str(invoice.total))
        self.assertEqual(info["reference"], invoice.number)
        self.assertTrue(info["payable"])
        self.assertEqual(self.client.get("/billing/summary/").data["payment_demo"], True)

        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "success"},
                             format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data, {"status": "paid", "return_path": "/admin/invoices"})
        invoice.refresh_from_db()
        self.assertEqual((invoice.status, invoice.paid_via), ("paid", "click"))
        self.assertTrue(OrderService.objects.filter(order=invoice.order, status="active").exists())
        tx = Transaction.objects.get(invoice=invoice)
        self.assertTrue(tx.external_id.startswith("demo-"))
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, 0)  # tashqi to'lov balansga tegmaydi
        summary = self.client.get("/billing/summary/").data
        # ...va balans kartasidagi "jami chiqim"ga ham kirmaydi (kirim − chiqim = balans)
        self.assertEqual((summary["total_income"], summary["total_expenses"]), ("0.00", "0.00"))

        # Ikkinchi marta to'lab bo'lmaydi
        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "success"},
                             format="json")
        self.assertEqual(r.status_code, 409)

    def test_topup_success_and_cancel(self):
        r = self.client.post("/billing/top-up/", {"amount": "120000", "method": "payme"}, format="json")
        self.assertEqual(r.status_code, 201)
        session = self.session_from(r.data["redirect_url"])
        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "success"},
                             format="json")
        self.assertEqual(r.data["return_path"], "/admin/payments")
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, Decimal("120000"))

        r = self.client.post("/billing/top-up/", {"amount": "5000", "method": "click"}, format="json")
        session = self.session_from(r.data["redirect_url"])
        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "cancel"},
                             format="json")
        self.assertEqual(r.data["status"], "cancelled")
        self.assertEqual(Transaction.objects.latest("id").status, "failed")
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, Decimal("120000"))

    def test_session_is_bound_to_user_and_tamper_proof(self):
        r = self.client.post("/billing/top-up/", {"amount": "10000", "method": "click"}, format="json")
        session = self.session_from(r.data["redirect_url"])

        self.assertEqual(self.client.get("/billing/demo/checkout/", {"session": session + "x"}).status_code, 400)
        self.login(self.make_user(email="other@test.uz"))
        self.assertEqual(self.client.get("/billing/demo/checkout/", {"session": session}).status_code, 404)
        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "success"},
                             format="json")
        self.assertEqual(r.status_code, 404)

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/billing/demo/checkout/", {"session": "x"}).status_code, 401)

    @override_settings(PAYMENT_DEMO_MODE=False)
    def test_endpoints_hidden_when_demo_disabled(self):
        self.assertEqual(self.client.get("/billing/demo/checkout/", {"session": "x"}).status_code, 404)
