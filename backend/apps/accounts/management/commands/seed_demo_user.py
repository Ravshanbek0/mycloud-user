"""
Portfolio demo akkauntini yaratadi yoki asl holiga qaytaradi (idempotent).

    python manage.py seed_demo            # avval katalog va geolokatsiya
    python manage.py seed_demo_user       # keyin demo akkaunt

Email va parol: DEMO_USER_EMAIL / DEMO_USER_PASSWORD (.env). Akkaunt landingda ochiq ko'rsatiladi,
shuning uchun parolni o'zgartirish va tiklash backendda yopiq (apps.accounts.demo).
Qayta ishga tushirish: parol tiklanadi, balans kamida DEMO_BALANCE ga yetkaziladi, faol xizmatlar
bo'lmasa — VPS va hosting yaratiladi. Kabinet "bo'sh" ko'rinmasligi uchun.
Bundan tashqari muddati 5 kunda tugaydigan "ko'rgazma" hosting bor — uzaytirish oqimini darhol sinash uchun
(har safar shu holatga qaytariladi).
"""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import IndividualProfile, User
from apps.billing.models import Invoice, Transaction
from apps.billing.services import credit_balance, pay_invoice_from_balance
from apps.catalog.models import OperatingSystem, Plan
from apps.geo.models import District, Region
from apps.orders.models import Order, OrderService, PaymentMethod
from apps.orders.services import add_months, add_service, cancel_order, create_order

DEMO_BALANCE = Decimal("1500000")
DEMO_SERVICES = [
    # (tarif nomi, muddat oy, konfiguratsiya qurilishi)
    ("VPS-500", 12, lambda: {"os": OperatingSystem.objects.filter(is_active=True, name__icontains="Ubuntu").first().id}),
    ("Host-Pro", 12, lambda: {"domain": "demo-portfolio.uz"}),
]
# Muddati tugayotgan ko'rgazma xizmati: domen bo'yicha topiladi
EXPIRING_DOMAIN = "renew-demo.uz"
EXPIRING_PLAN = ("Host-Start", 1)
EXPIRING_IN_DAYS = 5


class Command(BaseCommand):
    help = "Portfolio uchun himoyalangan demo akkaunt (faol xizmatlar va balans bilan)"

    @transaction.atomic
    def handle(self, *args, **options):
        email, password = settings.DEMO_USER_EMAIL, settings.DEMO_USER_PASSWORD
        if not email or not password:
            raise CommandError("DEMO_USER_EMAIL va DEMO_USER_PASSWORD .env faylida ko'rsatilishi kerak.")
        region = Region.objects.filter(name_uz="Toshkent shahri").first()
        if region is None:
            raise CommandError("Avval `python manage.py seed_demo` ni ishga tushiring.")
        district = District.objects.filter(region=region).first()

        user, created = User.objects.get_or_create(
            email=email,
            defaults=dict(
                first_name="Demo", last_name="Foydalanuvchi", phone_1="+998712055292",
                country=region.country, city_region=region, district=district, address_1="Bog'ishamol ko'chasi, 57",
            ),
        )
        user.set_password(password)
        user.is_active, user.is_email_verified = True, True
        user.save(update_fields=["password", "is_active", "is_email_verified"])
        IndividualProfile.objects.get_or_create(
            user=user,
            defaults=dict(birthdate="1995-01-01", jshshir="30101950000000", passport_seria="AA",
                          passport_number="0000000", given_by="Toshkent IIB", passport_expire_date="2035-01-01"),
        )

        if not OrderService.objects.filter(user=user, status=OrderService.Status.ACTIVE).exists():
            self._create_active_services(user)
        self._reset_expiring_showcase(user)

        user.refresh_from_db()
        if user.balance < DEMO_BALANCE:
            credit_balance(user, DEMO_BALANCE - user.balance, provider="admin",
                           description="Demo akkaunt balansi", kind=Transaction.Kind.DEPOSIT)

        if options["verbosity"]:
            action = "yaratildi" if created else "yangilandi"
            self.stdout.write(self.style.SUCCESS(f"Demo akkaunt {action}: {email}"))

    def _create_active_services(self, user):
        order = create_order(user, payment_method=PaymentMethod.BALANCE, notes="Portfolio demo")
        for tariff_name, months, make_config in DEMO_SERVICES:
            plan = Plan.objects.filter(tariff__name=tariff_name, period_months=months, is_active=True).first()
            if plan is None:
                raise CommandError(f"{tariff_name} ({months} oy) tarifi topilmadi — seed_demo ni ishga tushiring.")
            add_service(order, plan, make_config())
        order.refresh_from_db()
        credit_balance(user, order.total_cost, provider="admin", description="Demo xizmatlar uchun mablag'",
                       kind=Transaction.Kind.DEPOSIT)
        pay_invoice_from_balance(Invoice.objects.get(order=order))

    def _reset_expiring_showcase(self, user):
        service = OrderService.objects.filter(user=user, config__domain=EXPIRING_DOMAIN).order_by("id").first()
        if service is None:
            tariff_name, months = EXPIRING_PLAN
            plan = Plan.objects.filter(tariff__name=tariff_name, period_months=months, is_active=True).first()
            if plan is None:
                return
            order = create_order(user, payment_method=PaymentMethod.BALANCE, notes="Portfolio demo")
            service = add_service(order, plan, {"domain": EXPIRING_DOMAIN})
            order.refresh_from_db()
            credit_balance(user, order.total_cost, provider="admin", description="Demo xizmatlar uchun mablag'",
                           kind=Transaction.Kind.DEPOSIT)
            pay_invoice_from_balance(Invoice.objects.get(order=order))
            service.refresh_from_db()
        # Oldingi tashrif buyuruvchi yaratgan to'lanmagan uzaytirishlar bekor qilinadi
        for order in Order.objects.filter(renewal_of=service, status=Order.Status.PENDING):
            cancel_order(order)
        today = timezone.localdate()
        end = today + timedelta(days=EXPIRING_IN_DAYS)
        service.status = OrderService.Status.ACTIVE
        service.renewal_date = end
        service.activation_date = add_months(end, -service.period_months)
        service.invoice_option = OrderService.InvoiceOption.MANUAL
        service.save(update_fields=["status", "renewal_date", "activation_date", "invoice_option", "updated_at"])
