from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class Invoice(TimeStampedModel):
    class Status(models.TextChoices):
        UNPAID = "unpaid", "To'lanmagan"
        PAID = "paid", "To'langan"
        CANCELLED = "cancelled", "Bekor qilingan"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="invoices")
    order = models.OneToOneField("orders.Order", on_delete=models.PROTECT, related_name="invoice")
    number = models.CharField(max_length=32, unique=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.UNPAID, db_index=True)
    currency = models.CharField(max_length=3, default="UZS")
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    discount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    invoice_date = models.DateField()
    due_date = models.DateField()
    paid_at = models.DateTimeField(null=True, blank=True)
    paid_via = models.CharField(max_length=20, blank=True)

    class Meta:
        ordering = ["-invoice_date", "-id"]

    def __str__(self):
        return self.number


class Transaction(TimeStampedModel):
    class Kind(models.TextChoices):
        DEPOSIT = "deposit", "Balansni to'ldirish"
        PAYMENT = "payment", "Xizmat uchun to'lov"
        REFUND = "refund", "Qaytarish"
        ADJUSTMENT = "adjustment", "Tuzatish (admin)"

    class Direction(models.TextChoices):
        INCOMING = "incoming", "Kirim"
        OUTGOING = "outgoing", "Chiqim"

    class Status(models.TextChoices):
        PENDING = "pending", "Kutilmoqda"
        COMPLETED = "completed", "Bajarildi"
        FAILED = "failed", "Xato"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="transactions")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    direction = models.CharField(max_length=8, choices=Direction.choices, db_index=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.COMPLETED)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    # Balans ta'sir qilmaydigan tashqi to'lovlarda (bank/click orqali invoysni to'lash) null
    balance_after = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    provider = models.CharField(max_length=20, help_text="balance / click / payme / bank / admin")
    external_id = models.CharField(max_length=128, blank=True, db_index=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, null=True, blank=True, related_name="transactions")
    description = models.CharField(max_length=255)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="transaction_amount_positive"),
            models.UniqueConstraint(fields=["provider", "external_id"], condition=~models.Q(external_id=""),
                                    name="uniq_provider_external_id"),
        ]

    def __str__(self):
        return f"{self.get_direction_display()} {self.amount} ({self.user})"
