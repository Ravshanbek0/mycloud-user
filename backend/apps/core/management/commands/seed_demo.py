"""
Demo/boshlang'ich ma'lumotlar (idempotent — qayta ishga tushirish xavfsiz).

    python manage.py seed_demo

DIQQAT: narxlar va tarif nomlari namunaviy. Production'da admin panel orqali haqiqiy
ma'lumotlarni kiriting. Tarif nomlarida "Host"/"VPS"/"Colocation" so'zlari joriy frontend
mantiqi uchun saqlangan (FE-05: frontend `kind` maydoniga o'tishi kerak).
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import ColocationAddon, OperatingSystem, Plan, Service, Tariff
from apps.geo.models import Country, District, Region
from apps.orders.models import Coupon
from apps.support.models import Announcement, Department, KnowledgeArticle, KnowledgeCategory

UZ_REGIONS = {
    "Toshkent shahri": ["Bektemir", "Chilonzor", "Mirobod", "Mirzo Ulug'bek", "Olmazor", "Sergeli",
                        "Shayxontohur", "Uchtepa", "Yakkasaroy", "Yangihayot", "Yashnobod", "Yunusobod"],
    "Toshkent viloyati": ["Nurafshon", "Chirchiq", "Angren", "Olmaliq", "Zangiota", "Qibray"],
    "Andijon viloyati": ["Andijon shahri", "Asaka", "Xonobod", "Shahrixon", "Baliqchi"],
    "Buxoro viloyati": ["Buxoro shahri", "Kogon", "G'ijduvon", "Vobkent", "Romitan"],
    "Farg'ona viloyati": ["Farg'ona shahri", "Marg'ilon", "Qo'qon", "Rishton", "Oltiariq"],
    "Jizzax viloyati": ["Jizzax shahri", "Zomin", "G'allaorol", "Paxtakor"],
    "Xorazm viloyati": ["Urganch", "Xiva", "Xonqa", "Shovot"],
    "Namangan viloyati": ["Namangan shahri", "Chust", "Pop", "Uchqo'rg'on"],
    "Navoiy viloyati": ["Navoiy shahri", "Zarafshon", "Karmana", "Nurota"],
    "Qashqadaryo viloyati": ["Qarshi", "Shahrisabz", "Kitob", "G'uzor"],
    "Qoraqalpog'iston Respublikasi": ["Nukus", "Xo'jayli", "To'rtko'l", "Beruniy"],
    "Samarqand viloyati": ["Samarqand shahri", "Kattaqo'rg'on", "Urgut", "Bulung'ur", "Pastdarg'om"],
    "Sirdaryo viloyati": ["Guliston", "Yangiyer", "Shirin", "Sardoba"],
    "Surxondaryo viloyati": ["Termiz", "Denov", "Sherobod", "Sho'rchi"],
}

PERIOD_DISCOUNTS = [(1, 0), (3, 5), (6, 10), (12, 15)]

CATALOG = [
    {
        "service": {"uz": "Hosting", "ru": "Хостинг", "en": "Hosting"},
        "desc": {"uz": "Saytlar uchun ishonchli virtual hosting", "ru": "Надёжный виртуальный хостинг",
                 "en": "Reliable shared hosting"},
        "tariffs": [
            ("Host-Start", "hosting", 25000, "5 GB NVMe\n1 sayt\nBepul SSL\nKunlik zaxira nusxa", 8),
            ("Host-Pro", "hosting", 60000, "20 GB NVMe\n10 sayt\nBepul SSL\nKunlik zaxira nusxa", 9),
            ("Host-Business", "hosting", 120000, "50 GB NVMe\nCheksiz sayt\nAlohida IP\nPrioritet yordam", 9),
        ],
    },
    {
        "service": {"uz": "VPS serverlar", "ru": "VPS серверы", "en": "VPS servers"},
        "desc": {"uz": "To'liq root huquqli virtual serverlar", "ru": "Виртуальные серверы с root-доступом",
                 "en": "Virtual servers with full root access"},
        "tariffs": [
            ("VPS-250", "vps", 90000, "1 vCPU\n1 GB RAM\n25 GB NVMe\n1 IPv4", 8),
            ("VPS-500", "vps", 180000, "2 vCPU\n4 GB RAM\n50 GB NVMe\n1 IPv4", 9),
            ("VPS-1000", "vps", 350000, "4 vCPU\n8 GB RAM\n100 GB NVMe\n1 IPv4", 9),
        ],
    },
    {
        "service": {"uz": "Colocation", "ru": "Колокация", "en": "Colocation"},
        "desc": {"uz": "Serveringizni Toshkentdagi data-markazimizda joylashtiring",
                 "en": "Place your server in our Tashkent data center", "ru": "Размещение сервера в ЦОД"},
        "tariffs": [
            ("Colocation-1U", "colocation", 400000, "1U joy\n100 Mbit/s\n1 IPv4\n300 W quvvat", 8),
            ("Colocation-2U", "colocation", 700000, "2U joy\n100 Mbit/s\n2 IPv4\n500 W quvvat", 8),
        ],
    },
]


class Command(BaseCommand):
    help = "Demo katalog, geolokatsiya va qo'llab-quvvatlash ma'lumotlarini yaratadi"

    @transaction.atomic
    def handle(self, *args, **options):
        uz, _ = Country.objects.update_or_create(
            code="UZ", defaults={"name_uz": "O'zbekiston", "name_ru": "Узбекистан", "name_en": "Uzbekistan",
                                 "phone_code": "+998"})
        for region_name, districts in UZ_REGIONS.items():
            region, _ = Region.objects.get_or_create(country=uz, name_uz=region_name)
            for d in districts:
                District.objects.get_or_create(region=region, name_uz=d)

        for pos, block in enumerate(CATALOG):
            svc = Service.objects.filter(name_uz=block["service"]["uz"]).first() or Service()
            for lang in ("uz", "ru", "en"):
                setattr(svc, f"name_{lang}", block["service"][lang])
                setattr(svc, f"description_{lang}", block["desc"][lang])
            svc.position = pos
            svc.save()
            for tpos, (name, kind, price, props, rating) in enumerate(block["tariffs"]):
                tariff, _ = Tariff.objects.update_or_create(
                    name=name, defaults={"service": svc, "kind": kind, "properties_uz": props, "rating": rating,
                                         "description_uz": f"{name} tarifi", "position": tpos})
                for months, disc in PERIOD_DISCOUNTS:
                    Plan.objects.update_or_create(tariff=tariff, period_months=months,
                                                  defaults={"monthly_price": Decimal(price), "discount": disc})

        for name, family, version, price in [("Ubuntu", "linux", "24.04", 0), ("Debian", "linux", "12", 0),
                                             ("AlmaLinux", "linux", "9", 0),
                                             ("Windows Server", "windows", "2022", 120000)]:
            OperatingSystem.objects.update_or_create(name=name, version=version,
                                                     defaults={"family": family, "monthly_price": price})

        for name, price in [("Qo'shimcha IPv4 manzil", 30000), ("Qo'shimcha 100 Mbit/s", 150000),
                            ("UPS zaxira quvvat", 80000)]:
            ColocationAddon.objects.update_or_create(name_uz=name, defaults={"monthly_price": price})

        for name in ["Texnik yordam", "Moliya bo'limi", "Sotuv bo'limi"]:
            Department.objects.get_or_create(name_uz=name)

        Announcement.objects.get_or_create(
            title_uz="Yangi mijoz kabineti ishga tushdi",
            defaults={"body_uz": "Endi xizmatlarni onlayn buyurtma qilish va boshqarish mumkin."})
        cat, _ = KnowledgeCategory.objects.get_or_create(name_uz="Boshlash")
        KnowledgeArticle.objects.get_or_create(
            category=cat, title_uz="VPS serverga SSH orqali ulanish",
            defaults={"body_uz": "ssh root@SERVER_IP buyrug'i bilan ulaning. Parol email orqali yuboriladi."})
        Coupon.objects.get_or_create(code="WELCOME10", defaults={"discount_percent": 10, "max_uses": 1000})

        if options["verbosity"]:
            self.stdout.write(self.style.SUCCESS(
            f"OK: {Region.objects.count()} viloyat, {District.objects.count()} tuman, "
            f"{Tariff.objects.count()} tarif, {Plan.objects.count()} plan."))
