"""Pul bilan bog'liq barcha amallar shu yerda — har biri atomik va qatorni qulflaydi."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.core.exceptions import Conflict, PaymentRequired

from .models import Invoice, Transaction


def _invoice_number(invoice_id: int) -> str:
    return f"INV-{timezone.localdate().year}-{invoice_id:06d}"


def create_invoice_for_order(order) -> Invoice:
    today = timezone.localdate()
    invoice = Invoice.objects.create(
        user=order.user, order=order, number=f"TMP-{order.pk}-{timezone.now().timestamp()}",
        currency=order.user.currency, subtotal=order.subtotal, discount=order.discount_amount,
        total=order.total_cost, invoice_date=today, due_date=today + timedelta(days=settings.INVOICE_DUE_DAYS),
    )
    invoice.number = _invoice_number(invoice.pk)
    invoice.save(update_fields=["number"])
    return invoice


def sync_invoice_with_order(order) -> None:
    invoice = getattr(order, "invoice", None)
    if invoice and invoice.status == Invoice.Status.UNPAID:
        invoice.subtotal, invoice.discount, invoice.total = order.subtotal, order.discount_amount, order.total_cost
        invoice.save(update_fields=["subtotal", "discount", "total", "updated_at"])


@transaction.atomic
def credit_balance(user, amount: Decimal, *, provider: str, description: str, external_id: str = "",
                   kind=Transaction.Kind.DEPOSIT) -> Transaction:
    if amount <= 0:
        raise ValueError("Summa musbat bo'lishi kerak")
    if external_id and Transaction.objects.filter(provider=provider, external_id=external_id).exists():
        raise Conflict("Bu tranzaksiya allaqachon qayd etilgan.")  # idempotentlik
    locked = User.objects.select_for_update().get(pk=user.pk)
    locked.balance += amount
    locked.save(update_fields=["balance"])
    tx = Transaction.objects.create(
        user=locked, kind=kind, direction=Transaction.Direction.INCOMING, amount=amount,
        balance_after=locked.balance, provider=provider, external_id=external_id, description=description,
    )
    _notify_topup(tx)
    return tx


def _notify_topup(tx: Transaction) -> None:
    from apps.notifications.services import Kind, Level, notify

    notify(tx.user_id, Kind.BALANCE_TOPPED_UP, level=Level.SUCCESS, link="/admin/payments",
           amount=tx.amount, balance=tx.balance_after, provider=tx.provider)


@transaction.atomic
def pay_invoice_from_balance(invoice: Invoice) -> Invoice:
    from apps.orders.services import activate_order

    invoice = Invoice.objects.select_for_update().select_related("order").get(pk=invoice.pk)
    if invoice.status != Invoice.Status.UNPAID:
        raise Conflict("Hisob-faktura to'lanishi mumkin bo'lgan holatda emas.")
    if invoice.total <= 0:
        raise Conflict("Hisob-faktura summasi nol.")
    user = User.objects.select_for_update().get(pk=invoice.user_id)
    if user.balance < invoice.total:
        raise PaymentRequired(f"Balansda mablag' yetarli emas. Kerak: {invoice.total}, mavjud: {user.balance}.")

    user.balance -= invoice.total
    user.save(update_fields=["balance"])
    Transaction.objects.create(
        user=user, kind=Transaction.Kind.PAYMENT, direction=Transaction.Direction.OUTGOING, amount=invoice.total,
        balance_after=user.balance, provider="balance", invoice=invoice,
        description=f"{invoice.number} hisob-faktura to'lovi",
    )
    _mark_paid(invoice, via="balance")
    activate_order(invoice.order)
    return invoice


@transaction.atomic
def mark_invoice_paid_externally(invoice: Invoice, *, provider: str, external_id: str = "") -> Invoice:
    """Bank o'tkazmasi (admin tasdiqlaydi) yoki to'lov tizimi callback'i uchun."""
    from apps.orders.services import activate_order

    invoice = Invoice.objects.select_for_update().select_related("order").get(pk=invoice.pk)
    if invoice.status != Invoice.Status.UNPAID:
        raise Conflict("Hisob-faktura to'lanishi mumkin bo'lgan holatda emas.")
    Transaction.objects.create(
        user_id=invoice.user_id, kind=Transaction.Kind.PAYMENT, direction=Transaction.Direction.OUTGOING,
        amount=invoice.total, provider=provider, external_id=external_id, invoice=invoice,
        description=f"{invoice.number} hisob-faktura to'lovi ({provider})",
    )
    _mark_paid(invoice, via=provider)
    activate_order(invoice.order)
    return invoice


# Invoys qaysi usulda to'langani -> buyurtmaning `payment_method` qiymati
PAID_VIA_TO_METHOD = {"balance": "balance", "click": "click", "payme": "payme", "bank": "bank_transaction"}


def _mark_paid(invoice: Invoice, via: str) -> None:
    invoice.status = Invoice.Status.PAID
    invoice.paid_at = timezone.now()
    invoice.paid_via = via
    invoice.save(update_fields=["status", "paid_at", "paid_via", "updated_at"])
    # Buyurtma checkout'da bir usulni tanlab, keyin boshqasi bilan to'lanishi mumkin
    # (masalan, Click tanlab, hisob-fakturalar sahifasidan balansdan to'lash). Haqiqiy usulni saqlaymiz.
    method = PAID_VIA_TO_METHOD.get(via)
    order = invoice.order
    if method and order.payment_method != method:
        order.payment_method = method
        order.save(update_fields=["payment_method", "updated_at"])
    if not order.renewal_of_id:  # uzaytirish uchun alohida "xizmat uzaytirildi" xabari yuboriladi
        from apps.notifications.services import Kind, Level, notify

        notify(invoice.user_id, Kind.INVOICE_PAID, level=Level.SUCCESS, link="/admin/services",
               invoice=invoice.number, amount=invoice.total, via=via)


@transaction.atomic
def confirm_pending_deposit(tx: Transaction, *, external_id: str = "") -> Transaction:
    """
    Kutilayotgan (`pending`) balans to'ldirishni tasdiqlaydi: balans oshadi, tranzaksiya `completed`.
    Provayder callback'i (BE-01) yoki admin qo'lda chaqiradi. Ikki marta tasdiqlab bo'lmaydi.
    """
    tx = Transaction.objects.select_for_update().get(pk=tx.pk)
    if tx.kind != Transaction.Kind.DEPOSIT or tx.status != Transaction.Status.PENDING:
        raise Conflict("Faqat kutilayotgan balans to'ldirishni tasdiqlash mumkin.")
    user = User.objects.select_for_update().get(pk=tx.user_id)
    user.balance += tx.amount
    user.save(update_fields=["balance"])
    tx.status, tx.balance_after = Transaction.Status.COMPLETED, user.balance
    fields = ["status", "balance_after", "updated_at"]
    if external_id:
        tx.external_id = external_id
        fields.append("external_id")
    tx.save(update_fields=fields)
    _notify_topup(tx)
    return tx
