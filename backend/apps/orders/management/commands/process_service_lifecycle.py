from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.billing.models import Transaction
from apps.billing.services import pay_invoice_from_balance
from apps.core.exceptions import PaymentRequired
from apps.notifications.services import Kind, Level, notify
from apps.orders.models import OrderService
from apps.orders.services import create_renewal, pending_renewal, renewal_options

# Provayder (yoki demo sessiya, 30 daqiqa) shu vaqt ichida tasdiqlamagan to'ldirish — bekor qilingan
STALE_TOPUP_AFTER = timedelta(hours=24)
# Muddat tugashidan shuncha kun oldin uzaytirish hisob-fakturasi yaratiladi va eslatma yuboriladi
RENEWAL_NOTICE_DAYS = 7


class Command(BaseCommand):
    help = (
        "Kunlik xizmat ishi (cron, kuniga 1 marta). Qayta ishga tushirish xavfsiz (idempotent):\n"
        f"  - muddati {RENEWAL_NOTICE_DAYS} kun ichida tugaydigan xizmatlar uchun uzaytirish hisob-fakturasi\n"
        "    yaratadi va eslatma yuboradi;\n"
        "  - avto-uzaytirish yoqilgan xizmatlarni balansdan uzaytiradi (yetmasa — ogohlantiradi);\n"
        "  - muddati o'tgan faol xizmatlarni 'expired' holatiga o'tkazadi;\n"
        "  - 24 soatdan beri tasdiqlanmagan balans to'ldirishlarini 'failed' qiladi."
    )

    def handle(self, *args, **options):
        now, today = timezone.now(), timezone.localdate()
        stats = {"invoices": 0, "auto_renewed": 0, "auto_failed": 0}

        due = OrderService.objects.filter(
            status=OrderService.Status.ACTIVE, renewal_date__gte=today,
            renewal_date__lte=today + timedelta(days=RENEWAL_NOTICE_DAYS),
        ).select_related("plan__tariff")
        for service in due:
            self._handle_due(service, today, stats)

        expired = list(OrderService.objects.filter(status=OrderService.Status.ACTIVE, renewal_date__lt=today))
        OrderService.objects.filter(pk__in=[s.pk for s in expired]).update(
            status=OrderService.Status.EXPIRED, updated_at=now)
        for service in expired:
            notify(service.user_id, Kind.SERVICE_EXPIRED, level=Level.DANGER,
                   link=f"/admin/order-services/{service.pk}", dedupe_key=f"expired:{service.pk}:{service.renewal_date}",
                   service=service.tariff_name, date=service.renewal_date.isoformat())

        # Balans faqat tasdiqda oshadi, shuning uchun bu yerda pulga tegilmaydi — faqat holat
        stale = Transaction.objects.filter(
            kind=Transaction.Kind.DEPOSIT, status=Transaction.Status.PENDING, created_at__lt=now - STALE_TOPUP_AFTER
        ).update(status=Transaction.Status.FAILED, updated_at=now)

        self.stdout.write(self.style.SUCCESS(
            f"Uzaytirish hisob-fakturalari: {stats['invoices']}; avto-uzaytirildi: {stats['auto_renewed']}; "
            f"balans yetmadi: {stats['auto_failed']}; muddati tugadi: {len(expired)}; "
            f"eskirgan to'ldirishlar: {stale}."
        ))

    def _handle_due(self, service, today, stats):
        key = f"{service.pk}:{service.renewal_date}"
        link = f"/admin/order-services/{service.pk}"
        days = (service.renewal_date - today).days
        order = pending_renewal(service)
        if order is None:
            options = renewal_options(service)
            if not options:
                notify(service.user_id, Kind.SERVICE_EXPIRING, level=Level.WARNING, link=link,
                       dedupe_key=f"expiring:{key}", service=service.tariff_name,
                       date=service.renewal_date.isoformat(), days=days)
                return
            # Xizmat qaysi davrga olingan bo'lsa, shu davrga; u endi sotilmasa — eng qisqasiga
            months = next((o["period_months"] for o in options if o["period_months"] == service.period_months),
                          options[0]["period_months"])
            order = create_renewal(service, period_months=months)
            stats["invoices"] += 1
            notify(service.user_id, Kind.RENEWAL_INVOICE, level=Level.WARNING, link="/admin/invoices",
                   dedupe_key=f"renewal:{key}", service=service.tariff_name, invoice=order.invoice.number,
                   amount=order.invoice.total, date=service.renewal_date.isoformat(), days=days)

        if service.invoice_option != OrderService.InvoiceOption.AUTO:
            return
        try:
            with transaction.atomic():
                pay_invoice_from_balance(order.invoice)
            stats["auto_renewed"] += 1  # "xizmat uzaytirildi" xabarini activate_order yuboradi
        except PaymentRequired:
            stats["auto_failed"] += 1
            notify(service.user_id, Kind.AUTO_RENEW_FAILED, level=Level.DANGER, link="/admin/payments",
                   dedupe_key=f"autofail:{order.invoice.pk}:{today}", service=service.tariff_name,
                   invoice=order.invoice.number, amount=order.invoice.total, date=service.renewal_date.isoformat())
