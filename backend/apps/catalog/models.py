from decimal import ROUND_HALF_UP, Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

MONEY = Decimal("0.01")


class Service(models.Model):
    name = models.CharField(max_length=128)
    description = models.TextField(blank=True)
    position = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return self.name


class Tariff(models.Model):
    class Kind(models.TextChoices):
        HOSTING = "hosting", "Hosting"
        VPS = "vps", "VPS"
        VDS = "vds", "VDS"
        COLOCATION = "colocation", "Colocation"
        OTHER = "other", "Boshqa"

    service = models.ForeignKey(Service, on_delete=models.PROTECT, related_name="tariffs")
    # Frontend tarifni nomi bo'yicha qidiradi, shuning uchun nom unikal
    name = models.CharField(max_length=128, unique=True)
    kind = models.CharField(max_length=16, choices=Kind.choices, db_index=True,
                            help_text="Frontend hozircha nom ichidan 'host'/'vps' qidiradi; to'g'risi shu maydon.")
    description = models.TextField(blank=True)
    properties = models.TextField(blank=True, help_text="Har bir xususiyat yangi qatorda")
    rating = models.PositiveSmallIntegerField(default=8, validators=[MinValueValidator(1), MaxValueValidator(10)])
    # VDS kabi konfiguratsiya qilinadigan tariflar uchun resurs limitlari (ixtiyoriy)
    specs = models.JSONField(default=dict, blank=True)
    position = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return self.name


class Plan(models.Model):
    tariff = models.ForeignKey(Tariff, on_delete=models.PROTECT, related_name="plans")
    period_months = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(60)])
    monthly_price = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(100)],
                                                help_text="Foizda (0-100)")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tariff", "period_months"]
        constraints = [models.UniqueConstraint(fields=["tariff", "period_months"], name="uniq_plan_period")]

    def __str__(self):
        return f"{self.tariff.name} / {self.period_months} oy"

    @property
    def discounted_monthly_price(self) -> Decimal:
        price = self.monthly_price * (Decimal(100) - self.discount) / Decimal(100)
        return price.quantize(MONEY, rounding=ROUND_HALF_UP)

    @property
    def total_price(self) -> Decimal:
        return (self.discounted_monthly_price * self.period_months).quantize(MONEY)


class OperatingSystem(models.Model):
    name = models.CharField(max_length=64)
    family = models.CharField(max_length=32, blank=True, help_text="linux / windows / bsd")
    version = models.CharField(max_length=32, blank=True)
    monthly_price = models.DecimalField(max_digits=12, decimal_places=2, default=0,
                                        help_text="Litsenziya narxi (masalan Windows), bo'lmasa 0")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "version"]

    def __str__(self):
        return f"{self.name} {self.version}".strip()


class ColocationAddon(models.Model):
    name = models.CharField(max_length=128)
    description = models.TextField(blank=True)
    monthly_price = models.DecimalField(max_digits=12, decimal_places=2)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
