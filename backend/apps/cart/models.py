from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel

MAX_CART_ITEMS = 50


class Cart(TimeStampedModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cart")

    def __str__(self):
        return f"Cart #{self.pk} ({self.user})"

    @property
    def total_monthly(self) -> Decimal:
        return sum((i.price_per_month for i in self.items.all()), Decimal("0"))

    @property
    def total(self) -> Decimal:
        return sum((i.total_price for i in self.items.all()), Decimal("0"))


class CartItem(TimeStampedModel):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    plan = models.ForeignKey("catalog.Plan", on_delete=models.CASCADE, related_name="+")
    # Toza (tekshirilgan) konfiguratsiya + frontend uchun ko'rsatish maydonlari
    configs = models.JSONField(default=dict)
    price_per_month = models.DecimalField(max_digits=12, decimal_places=2)
    total_price = models.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        ordering = ["created_at", "id"]
