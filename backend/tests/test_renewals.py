"""Xizmatni uzaytirish, avto-uzaytirish va bildirishnomalar."""
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from urllib.parse import parse_qs, urlparse

from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone

from apps.billing.models import Invoice, Transaction
from apps.catalog.models import Plan
from apps.notifications.models import Notification
from apps.orders.models import Order, OrderService
from apps.orders.services import add_months
from apps.support.models import Department, Ticket, TicketMessage

from .base import BaseAPITest

SVC = "/order-services/auth-user-order-service"


@override_settings(PAYMENT_DEMO_MODE=True, FRONTEND_URL="http://front.test")
class RenewalTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user(balance=Decimal("0")))
        self.plan = Plan.objects.get(tariff__name="Host-Pro", period_months=6)
        self.service = self.buy_service()

    def buy_service(self):
        self.user.balance = Decimal("10000000")
        self.user.save(update_fields=["balance"])
        self.client.post("/shopping-cart-item/auth-user-cart-item/create/",
                         {"plan": self.plan.id, "configs": {"domain": "renew.uz"}}, format="json")
        r = self.client.post("/orders/checkout/", {"payment_method": "balance"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self.client.post(f"/billing/invoices/{r.data['invoice']['id']}/pay/",
                                          {"method": "balance"}, format="json").status_code, 200)
        # Testlar uchun aniq balans: xarid ta'sirini olib tashlaymiz
        Transaction.objects.filter(user=self.user).delete()
        Notification.objects.filter(user=self.user).delete()
        self.set_balance(0)
        return OrderService.objects.get(order_id=r.data["id"])

    def set_balance(self, amount):
        self.user.balance = Decimal(amount)
        self.user.save(update_fields=["balance"])

    def balance(self):
        self.user.refresh_from_db()
        return self.user.balance

    def renew(self, months, pay=False):
        return self.client.post(f"{SVC}/{self.service.pk}/renew/",
                                {"period_months": months, "pay_from_balance": pay}, format="json")

    def option(self, months):
        options = self.client.get(f"{SVC}/{self.service.pk}/renew/").data["options"]
        return next(o for o in options if o["period_months"] == months)

    def run_lifecycle(self):
        call_command("process_service_lifecycle", stdout=StringIO())

    def kinds(self):
        return list(Notification.objects.filter(user=self.user).values_list("kind", flat=True))

    # --- qo'lda uzaytirish --------------------------------------------------------------------
    def test_options_are_priced_by_server(self):
        options = self.client.get(f"{SVC}/{self.service.pk}/renew/").data["options"]
        self.assertTrue(options)
        for o in options:
            plan = Plan.objects.get(pk=o["plan"])
            self.assertEqual(plan.tariff_id, self.plan.tariff_id)
            self.assertEqual(Decimal(o["total"]), Decimal(o["monthly_price"]) * o["period_months"])

    def test_renew_from_balance_extends_from_current_end(self):
        old_end = self.service.renewal_date
        price = Decimal(self.option(12)["total"])
        self.set_balance(price + 1000)

        r = self.renew(12, pay=True)
        self.assertEqual(r.status_code, 201, r.data)
        self.service.refresh_from_db()
        self.assertEqual(self.service.renewal_date, add_months(old_end, 12))
        self.assertEqual(self.service.status, "active")
        self.assertEqual(self.balance(), Decimal("1000"))
        self.assertEqual(r.data["order"]["renewal"]["months"], 12)
        self.assertEqual(r.data["order"]["invoice"]["status"], "paid")
        self.assertIn("service_renewed", self.kinds())
        self.assertNotIn("invoice_paid", self.kinds())  # uzaytirish uchun bitta xabar yetarli

    def test_renew_without_enough_balance_saves_nothing(self):
        self.set_balance(1000)
        orders_before = Order.objects.count()
        r = self.renew(6, pay=True)
        self.assertEqual(r.status_code, 402)
        self.assertEqual(Order.objects.count(), orders_before)
        self.assertEqual(self.balance(), Decimal("1000"))

    def test_renewal_invoice_paid_by_card_extends_without_touching_balance(self):
        old_end = self.service.renewal_date
        self.set_balance(500)
        r = self.renew(6)
        self.assertEqual(r.status_code, 201, r.data)
        invoice = Invoice.objects.get(pk=r.data["order"]["invoice"]["id"])
        self.assertEqual(invoice.status, "unpaid")
        items = self.client.get(f"/billing/invoices/{invoice.pk}/").data["items"]
        self.assertEqual((items[0]["id"], items[0]["renewal"], items[0]["plan"]["period_months"]),
                         (self.service.pk, True, 6))

        pay = self.client.post(f"/billing/invoices/{invoice.pk}/pay/", {"method": "click"}, format="json")
        session = parse_qs(urlparse(pay.data["redirect_url"]).query)["session"][0]
        self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": "success"}, format="json")

        self.service.refresh_from_db()
        self.assertEqual(self.service.renewal_date, add_months(old_end, 6))
        self.assertEqual(self.balance(), Decimal("500"))

    def test_new_renewal_replaces_unpaid_one(self):
        first = self.renew(6).data["order"]
        second = self.renew(12).data["order"]
        self.assertEqual(Invoice.objects.get(pk=first["invoice"]["id"]).status, "cancelled")
        self.assertEqual(Invoice.objects.get(pk=second["invoice"]["id"]).status, "unpaid")
        detail = self.client.get(f"{SVC}/{self.service.pk}/").data
        self.assertEqual(detail["pending_renewal"]["invoice"], second["invoice"]["id"])

    def test_expired_service_renews_from_today(self):
        OrderService.objects.filter(pk=self.service.pk).update(
            status="expired", renewal_date=timezone.localdate() - timedelta(days=10))
        self.set_balance(Decimal(self.option(6)["total"]))
        self.assertEqual(self.renew(6, pay=True).status_code, 201)
        self.service.refresh_from_db()
        self.assertEqual((self.service.status, self.service.renewal_date),
                         ("active", add_months(timezone.localdate(), 6)))

    def test_cannot_renew_pending_or_foreign_service(self):
        OrderService.objects.filter(pk=self.service.pk).update(status="pending")
        self.assertEqual(self.renew(6).status_code, 409)
        other = self.make_user(email="other@test.uz")
        self.login(other)
        self.assertEqual(self.renew(6).status_code, 404)

    def test_cancel_unpaid_renewal_order(self):
        order = self.renew(6).data["order"]
        r = self.client.post(f"/orders/auth-user-order/{order['id']}/cancel/")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Invoice.objects.get(pk=order["invoice"]["id"]).status, "cancelled")

    # --- kunlik buyruq va avto-uzaytirish -----------------------------------------------------
    def expire_in(self, days):
        OrderService.objects.filter(pk=self.service.pk).update(renewal_date=timezone.localdate() + timedelta(days=days))
        self.service.refresh_from_db()

    def test_lifecycle_creates_one_renewal_invoice_and_notice(self):
        self.expire_in(5)
        self.run_lifecycle()
        self.run_lifecycle()  # qayta ishga tushirish dublikat yaratmaydi
        orders = Order.objects.filter(renewal_of=self.service)
        self.assertEqual(orders.count(), 1)
        self.assertEqual(orders.get().renewal_months, self.service.period_months)
        self.assertEqual(self.kinds().count("renewal_invoice"), 1)

    def test_auto_renew_pays_from_balance(self):
        r = self.client.post(f"{SVC}/{self.service.pk}/auto-renew/", {"enabled": True}, format="json")
        self.assertTrue(r.data["auto_renew"])
        self.expire_in(3)
        end = self.service.renewal_date
        price = Decimal(self.option(self.service.period_months)["total"])
        self.set_balance(price)

        self.run_lifecycle()
        self.service.refresh_from_db()
        self.assertEqual(self.service.renewal_date, add_months(end, self.service.period_months))
        self.assertEqual(self.balance(), 0)
        self.assertIn("service_renewed", self.kinds())
        tx = Transaction.objects.get(user=self.user, direction="outgoing")
        self.assertEqual((tx.amount, tx.provider, tx.balance_after), (price, "balance", Decimal("0")))

    def test_auto_renew_without_balance_warns_and_keeps_invoice(self):
        self.client.post(f"{SVC}/{self.service.pk}/auto-renew/", {"enabled": True}, format="json")
        self.expire_in(2)
        self.set_balance(100)
        self.run_lifecycle()
        self.assertEqual(self.balance(), Decimal("100"))
        self.assertIn("auto_renew_failed", self.kinds())
        self.assertTrue(Order.objects.filter(renewal_of=self.service, status="pending").exists())

    def test_expired_service_gets_one_notice(self):
        self.expire_in(-1)
        self.run_lifecycle()
        self.run_lifecycle()
        self.service.refresh_from_db()
        self.assertEqual(self.service.status, "expired")
        self.assertEqual(self.kinds().count("service_expired"), 1)


class NotificationApiTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user())

    def test_topup_and_staff_reply_create_notifications(self):
        from apps.billing.services import credit_balance

        credit_balance(self.user, Decimal("5000"), provider="admin", description="test")
        ticket = Ticket.objects.create(user=self.user, department=Department.objects.first(), subject="Yordam")
        TicketMessage.objects.create(ticket=ticket, author=self.user, body="savol")  # mijozning o'zi — xabar yo'q
        staff = self.make_user(email="staff@test.uz", is_staff=True)
        TicketMessage.objects.create(ticket=ticket, author=staff, body="javob", is_staff_reply=True)

        data = self.client.get("/notifications/").data
        items = data["results"] if isinstance(data, dict) else data
        self.assertEqual([n["kind"] for n in items], ["ticket_reply", "balance_topped_up"])
        self.assertEqual(items[1]["params"]["amount"], "5000")
        self.assertEqual(self.client.get("/notifications/unread-count/").data["unread"], 2)

    def test_mark_read_is_scoped_to_owner(self):
        mine = Notification.objects.create(user=self.user, kind="invoice_paid")
        other = Notification.objects.create(user=self.make_user(email="x@test.uz"), kind="invoice_paid")
        self.assertEqual(self.client.post(f"/notifications/{other.pk}/read/").status_code, 404)
        self.assertTrue(self.client.post(f"/notifications/{mine.pk}/read/").data["is_read"])
        Notification.objects.create(user=self.user, kind="service_expired")
        self.assertEqual(self.client.post("/notifications/read-all/").data["updated"], 1)
        self.assertEqual(self.client.get("/notifications/unread-count/").data["unread"], 0)
        other.refresh_from_db()
        self.assertFalse(other.is_read)
