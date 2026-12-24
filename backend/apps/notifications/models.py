from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class Notification(TimeStampedModel):
    """
    Kabinetdagi bildirishnoma.

    Matn bazada saqlanmaydi: `kind` + `params` yuboriladi, frontend uni foydalanuvchi tanlagan
    tilda (uz/ru/en) `notifications.kind.<kind>` kaliti orqali ko'rsatadi.
    """

    class Kind(models.TextChoices):
        INVOICE_PAID = "invoice_paid", "Hisob-faktura to'landi"
        BALANCE_TOPPED_UP = "balance_topped_up", "Balans to'ldirildi"
        SERVICE_RENEWED = "service_renewed", "Xizmat uzaytirildi"
        RENEWAL_INVOICE = "renewal_invoice", "Uzaytirish hisob-fakturasi"
        AUTO_RENEW_FAILED = "auto_renew_failed", "Avto-uzaytirish amalga oshmadi"
        SERVICE_EXPIRING = "service_expiring", "Xizmat muddati tugayapti"
        SERVICE_EXPIRED = "service_expired", "Xizmat muddati tugadi"
        TICKET_REPLY = "ticket_reply", "Murojaatga javob"

    class Level(models.TextChoices):
        INFO = "info", "Ma'lumot"
        SUCCESS = "success", "Muvaffaqiyat"
        WARNING = "warning", "Ogohlantirish"
        DANGER = "danger", "Xavf"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=32, choices=Kind.choices)
    level = models.CharField(max_length=8, choices=Level.choices, default=Level.INFO)
    params = models.JSONField(default=dict, blank=True)
    link = models.CharField(max_length=255, blank=True, help_text="Kabinet ichidagi yo'l, masalan /admin/invoices")
    # Kunlik buyruq bir hodisa uchun qayta-qayta xabar yubormasligi uchun
    dedupe_key = models.CharField(max_length=128, blank=True, db_index=True)
    is_read = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["user", "is_read"])]

    def __str__(self):
        return f"{self.get_kind_display()} → {self.user}"
