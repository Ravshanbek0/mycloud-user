"""
Pul oqimlari bo'yicha regressiya testlari.

Asosiy qoida (invariant): foydalanuvchi balansi = balansga ta'sir qilgan bajarilgan kirimlar −
chiqimlar. Click/Payme kartasi orqali to'g'ridan-to'g'ri to'langan invoys balansga tegmaydi.
"""
from decimal import Decimal
from urllib.parse import parse_qs, urlparse

from django.db.models import Q, Sum
from django.test import override_settings

from apps.billing.models import Invoice, Transaction
from apps.catalog.models import Plan
from apps.orders.models import Coupon, Order, OrderService

from .base import BaseAPITest


@override_settings(PAYMENT_DEMO_MODE=True, FRONTEND_URL="http://front.test")
class MoneyFlowTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.user = self.login(self.make_user(balance=Decimal("0")))
        self.plan = Plan.objects.get(tariff__name="Host-Pro", period_months=6)

    # --- yordamchilar -------------------------------------------------------------------------
    def checkout(self, method, coupon=None):
        self.client.post("/shopping-cart-item/auth-user-cart-item/create/",
                         {"plan": self.plan.id, "configs": {"domain": "flow.uz"}}, format="json")
        payload = {"payment_method": method, **({"coupon": coupon} if coupon else {})}
        r = self.client.post("/orders/checkout/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return Invoice.objects.select_related("order").get(pk=r.data["invoice"]["id"])

    def give_balance(self, amount):
        """Demo shlyuz orqali balansni to'ldirish — haqiqiy foydalanuvchi yo'li."""
        r = self.client.post("/billing/top-up/", {"amount": amount, "method": "payme"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.demo_confirm(r.data["redirect_url"])

    def demo_confirm(self, redirect_url, outcome="success"):
        session = parse_qs(urlparse(redirect_url).query)["session"][0]
        r = self.client.post("/billing/demo/checkout/confirm/", {"session": session, "outcome": outcome}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        return r

    def pay(self, invoice, method):
        return self.client.post(f"/billing/invoices/{invoice.pk}/pay/", {"method": method}, format="json")

    def balance(self):
        self.user.refresh_from_db()
        return self.user.balance

    def assert_ledger_consistent(self):
        agg = Transaction.objects.filter(
            user=self.user, status="completed", balance_after__isnull=False
        ).aggregate(i=Sum("amount", filter=Q(direction="incoming")), o=Sum("amount", filter=Q(direction="outgoing")))
        self.assertEqual((agg["i"] or 0) - (agg["o"] or 0), self.balance())
        s = self.client.get("/billing/summary/").data
        self.assertEqual(Decimal(s["total_income"]) - Decimal(s["total_expenses"]), Decimal(s["balance"]))

    # --- testlar ------------------------------------------------------------------------------
    def test_pay_from_balance_deducts_exact_amount(self):
        invoice = self.checkout("balance")
        self.give_balance(int(invoice.total) + 50_000)
        before = self.balance()

        r = self.pay(invoice, "balance")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.balance(), before - invoice.total)
        tx = Transaction.objects.get(invoice=invoice)
        self.assertEqual((tx.direction, tx.provider, tx.balance_after), ("outgoing", "balance", self.balance()))
        self.assertEqual(self.client.get("/billing/summary/").data["total_expenses"], f"{invoice.total:.2f}")
        self.assert_ledger_consistent()

    def test_card_payment_does_not_touch_balance(self):
        self.give_balance(300_000)
        invoice = self.checkout("click")
        self.demo_confirm(self.pay(invoice, "click").data["redirect_url"])

        invoice.refresh_from_db()
        self.assertEqual(invoice.status, "paid")
        self.assertEqual(self.balance(), Decimal("300000"))
        self.assertIsNone(Transaction.objects.get(invoice=invoice).balance_after)
        self.assert_ledger_consistent()

    def test_switching_to_balance_after_checkout_with_click(self):
        """Savatda Click tanlangan, keyin hisob-fakturalar sahifasidan balansdan to'langan."""
        invoice = self.checkout("click")
        self.give_balance(int(invoice.total))

        self.assertEqual(self.pay(invoice, "balance").status_code, 200)
        self.assertEqual(self.balance(), 0)
        order = Order.objects.get(pk=invoice.order_id)
        self.assertEqual((order.status, order.payment_method), ("paid", "balance"))
        self.assert_ledger_consistent()

    def test_insufficient_balance_changes_nothing(self):
        invoice = self.checkout("balance")
        self.give_balance(int(invoice.total) - 1)
        before = self.balance()

        r = self.pay(invoice, "balance")
        self.assertEqual(r.status_code, 402)
        self.assertEqual(self.balance(), before)
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, "unpaid")
        self.assertFalse(OrderService.objects.filter(order=invoice.order, status="active").exists())
        self.assertFalse(Transaction.objects.filter(invoice=invoice).exists())

    def test_cannot_pay_twice(self):
        invoice = self.checkout("balance")
        self.give_balance(int(invoice.total) * 2)
        self.assertEqual(self.pay(invoice, "balance").status_code, 200)
        after_first = self.balance()

        self.assertEqual(self.pay(invoice, "balance").status_code, 409)
        self.assertEqual(self.pay(invoice, "click").status_code, 409)
        self.assertEqual(self.balance(), after_first)
        self.assertEqual(Transaction.objects.filter(invoice=invoice).count(), 1)

    def test_cancelled_topup_does_not_credit(self):
        r = self.client.post("/billing/top-up/", {"amount": 100_000, "method": "click"}, format="json")
        self.demo_confirm(r.data["redirect_url"], outcome="cancel")
        self.assertEqual(self.balance(), 0)
        self.assertEqual(Transaction.objects.get(pk=r.data["transaction_id"]).status, "failed")
        self.assert_ledger_consistent()

    def test_cancelled_order_cannot_be_paid_and_releases_coupon(self):
        coupon = Coupon.objects.create(code="FLOW10", discount_percent=10, max_uses=1)
        invoice = self.checkout("balance", coupon="FLOW10")
        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 1)
        self.assertEqual(invoice.discount, (invoice.subtotal * Decimal("0.10")).quantize(Decimal("0.01")))

        self.assertEqual(self.client.post(f"/orders/auth-user-order/{invoice.order_id}/cancel/").status_code, 200)
        invoice.refresh_from_db()
        coupon.refresh_from_db()
        self.assertEqual(invoice.status, "cancelled")
        self.assertEqual(coupon.used_count, 0)  # limit qayta bo'shadi
        self.assertGreater(invoice.total, 0)  # bekor qilingan invoys asl summasini saqlaydi

        self.give_balance(int(invoice.total))
        self.assertEqual(self.pay(invoice, "balance").status_code, 409)
        self.assertEqual(self.balance(), invoice.total)

    def test_mixed_history_keeps_ledger_consistent(self):
        self.give_balance(2_000_000)
        a = self.checkout("balance")
        self.pay(a, "balance")
        b = self.checkout("payme")
        self.demo_confirm(self.pay(b, "payme").data["redirect_url"])
        c = self.checkout("click")
        self.pay(c, "balance")

        self.assertEqual(self.balance(), Decimal("2000000") - a.total - c.total)
        self.assert_ledger_consistent()


class LifecycleCommandTests(BaseAPITest):
    def test_stale_pending_topups_are_failed_without_touching_balance(self):
        from datetime import timedelta

        from django.core.management import call_command
        from django.utils import timezone

        user = self.make_user()
        mk = dict(user=user, kind="deposit", direction="incoming", status="pending", amount=50_000,
                  provider="click", description="Balansni to'ldirish")
        old, fresh = Transaction.objects.create(**mk), Transaction.objects.create(**mk)
        Transaction.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=2))

        call_command("process_service_lifecycle", stdout=open(__import__("os").devnull, "w"))
        old.refresh_from_db()
        fresh.refresh_from_db()
        user.refresh_from_db()
        self.assertEqual((old.status, fresh.status), ("failed", "pending"))
        self.assertEqual(user.balance, 0)
