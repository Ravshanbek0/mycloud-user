from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel


class PaymentMethod(models.TextChoices):
    CLICK = "click", "Click"
    PAYME = "payme", "Payme"
    BANK_TRANSACTION = "bank_transaction", "Bank o'tkazmasi"
    BALANCE = "balance", "Balansdan"


class Coupon(TimeStampedModel):
    code = models.CharField(max_length=32, unique=True)
    discount_percent = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(100)])
    valid_from = models.DateTimeField(null=True, blank=True)
    valid_until = models.DateTimeField(null=True, blank=True)
    max_uses = models.PositiveIntegerField(null=True, blank=True, help_text="Bo'sh — cheksiz")
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.code

    def is_usable(self, now=None) -> bool:
        now = now or timezone.now()
        return (
            self.is_active
            and (self.valid_from is None or self.valid_from <= now)
            and (self.valid_until is None or now <= self.valid_until)
            and (self.max_uses is None or self.used_count < self.max_uses)
        )


class Order(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "To'lov kutilmoqda"
        PAID = "paid", "To'langan"
        CANCELLED = "cancelled", "Bekor qilingan"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders")
    user_order_number = models.PositiveIntegerField(help_text="Foydalanuvchi bo'yicha tartib raqami")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    reason = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)
    coupon = models.ForeignKey(Coupon, on_delete=models.SET_NULL, null=True, blank=True)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    total_cost = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    order_date = models.DateTimeField(default=timezone.now)
    # Uzaytirish buyurtmasi: yangi xizmat emas, mavjud xizmat muddatini `renewal_months` oyga cho'zadi
    renewal_of = models.ForeignKey("OrderService", on_delete=models.PROTECT, null=True, blank=True,
                                   related_name="renewal_orders")
    renewal_months = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["-order_date", "-id"]
        constraints = [models.UniqueConstraint(fields=["user", "user_order_number"], name="uniq_user_order_number")]

    def __str__(self):
        return f"Order #{self.user_order_number} ({self.user})"


class OrderService(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Kutilmoqda"
        ACTIVE = "active", "Faol"
        SUSPENDED = "suspended", "To'xtatilgan"
        EXPIRED = "expired", "Muddati tugagan"
        CANCELED = "canceled", "Bekor qilingan"

    class InvoiceOption(models.TextChoices):
        MANUAL = "manual", "Qo'lda to'lash"
        AUTO = "auto", "Balansdan avtomatik"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="order_services")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="order_services")
    plan = models.ForeignKey("catalog.Plan", on_delete=models.PROTECT, related_name="+")
    service_type = models.CharField(max_length=16)  # Tariff.Kind
    config = models.JSONField(default=dict)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True)
    invoice_option = models.CharField(max_length=8, choices=InvoiceOption.choices, default=InvoiceOption.MANUAL)
    # Narxlar buyurtma paytida "muzlatiladi": keyin tarif narxi o'zgarsa ham buyurtma o'zgarmaydi
    tariff_name = models.CharField(max_length=128)
    period_months = models.PositiveSmallIntegerField()
    price_per_month = models.DecimalField(max_digits=12, decimal_places=2)
    total_cost = models.DecimalField(max_digits=14, decimal_places=2)
    activation_date = models.DateField(null=True, blank=True)
    renewal_date = models.DateField(null=True, blank=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.tariff_name} #{self.pk}"
