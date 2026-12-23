from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.orders.models import OrderService


class Command(BaseCommand):
    help = (
        "Muddati o'tgan faol xizmatlarni 'expired' holatiga o'tkazadi. Cron orqali kuniga 1 marta ishga tushiring.\n"
        "TODO (BE-04): muddatidan oldin uzaytirish hisob-fakturasi va email eslatma yaratish."
    )

    def handle(self, *args, **options):
        today = timezone.localdate()
        n = OrderService.objects.filter(status=OrderService.Status.ACTIVE, renewal_date__lt=today).update(
            status=OrderService.Status.EXPIRED, updated_at=timezone.now()
        )
        self.stdout.write(self.style.SUCCESS(f"{n} ta xizmat muddati tugagan deb belgilandi."))
