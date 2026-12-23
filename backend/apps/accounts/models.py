from decimal import Decimal

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone

phone_validator = RegexValidator(r"^\+998\d{9}$", "Telefon +998XXXXXXXXX formatida bo'lishi kerak.")
digits = lambda n: RegexValidator(rf"^\d{{{n}}}$", f"Qiymat {n} ta raqamdan iborat bo'lishi kerak.")  # noqa: E731


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra):
        if not email:
            raise ValueError("Email majburiy")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.update(is_staff=True, is_superuser=True, is_email_verified=True)
        return self._create_user(email, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    class UserType(models.TextChoices):
        INDIVIDUAL = "I", "Jismoniy shaxs"
        LEGAL = "L", "Yuridik shaxs"

    class Gender(models.TextChoices):
        MALE = "M", "Erkak"
        FEMALE = "F", "Ayol"

    class Currency(models.TextChoices):
        UZS = "UZS", "So'm"
        USD = "USD", "US Dollar"

    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=64)
    last_name = models.CharField(max_length=64)
    surname = models.CharField("Otasining ismi", max_length=64, blank=True)
    user_type = models.CharField(max_length=1, choices=UserType.choices, default=UserType.INDIVIDUAL)
    gender = models.CharField(max_length=1, choices=Gender.choices, blank=True)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.UZS)

    phone_1 = models.CharField(max_length=13, validators=[phone_validator])
    phone_2 = models.CharField(max_length=13, validators=[phone_validator], blank=True)
    country = models.ForeignKey("geo.Country", on_delete=models.PROTECT, null=True, blank=True)
    city_region = models.ForeignKey("geo.Region", on_delete=models.PROTECT, null=True, blank=True)
    district = models.ForeignKey("geo.District", on_delete=models.PROTECT, null=True, blank=True)
    address_1 = models.CharField(max_length=255, blank=True)
    address_2 = models.CharField(max_length=255, blank=True)
    zip_code = models.CharField(max_length=12, blank=True)
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)

    # Balans faqat apps.billing.services orqali (select_for_update bilan) o'zgartiriladi
    balance = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))

    is_email_verified = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self):
        return self.email

    @property
    def full_name(self):
        return " ".join(p for p in (self.last_name, self.first_name, self.surname) if p)


class IndividualProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="individual")
    birthdate = models.DateField()
    jshshir = models.CharField("JShShIR (PINFL)", max_length=14, validators=[digits(14)])
    passport_seria = models.CharField(max_length=2, validators=[RegexValidator(r"^[A-Z]{2}$")])
    passport_number = models.CharField(max_length=7, validators=[digits(7)])
    given_by = models.CharField(max_length=255)
    passport_expire_date = models.DateField()

    def __str__(self):
        return f"{self.passport_seria}{self.passport_number}"


class LegalEntityProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="legal_entity")
    company_name = models.CharField(max_length=255)
    bank_name = models.CharField(max_length=255)
    account_number = models.CharField(max_length=20, validators=[digits(20)])
    inn = models.CharField("INN (STIR)", max_length=9, validators=[digits(9)])
    mfo = models.CharField("MFO", max_length=5, validators=[digits(5)])
    oked = models.CharField("OKED", max_length=5, validators=[digits(5)])

    def __str__(self):
        return self.company_name
