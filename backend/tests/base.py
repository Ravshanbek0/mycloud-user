from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APITestCase

from apps.accounts.models import IndividualProfile, User
from apps.geo.models import District, Region

TEST_PASSWORD = "Str0ng-Test-Pass!"  # faqat testlar uchun


class BaseAPITest(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)
        cls.region = Region.objects.get(name_uz="Toshkent shahri")
        cls.district = District.objects.get(region=cls.region, name_uz="Chilonzor")
        cls.country = cls.region.country

    def setUp(self):
        cache.clear()  # throttling hisoblagichlarini tozalash

    def make_user(self, email="user@test.uz", balance=0, **extra):
        user = User.objects.create_user(
            email=email, password=TEST_PASSWORD, first_name="Ali", last_name="Valiyev", surname="Karimovich",
            phone_1="+998901234567", country=self.country, city_region=self.region, district=self.district,
            balance=balance, **extra,
        )
        IndividualProfile.objects.create(
            user=user, birthdate="1990-01-01", jshshir="12345678901234", passport_seria="AA",
            passport_number="1234567", given_by="Toshkent IIB", passport_expire_date="2030-01-01",
        )
        return user

    def login(self, user):
        self.client.force_authenticate(user)
        return user

    def frontend_register_payload(self, **overrides):
        """SignIn.jsx yuboradigan aynan shu shakldagi payload (parseFloat, string id'lar)."""
        payload = {
            "email": "new@test.uz", "password": TEST_PASSWORD, "user_type": "I",
            "first_name": "Ali", "last_name": "Valiyev", "surname": "Karimovich",
            "country": str(self.country.id), "city_region": str(self.region.id), "district": str(self.district.id),
            "address_1": "Bunyodkor 1", "phone_1": "+998901234567", "zip_code": "100000",
            "individual_data": {
                "birthdate": "1990-01-01", "JShShIR": 12345678901234, "passport_seria": "aa",
                "passport_number": 123456, "given_by": "Toshkent IIB", "passport_expire_date": "2030-01-01",
            },
        }
        payload.update(overrides)
        return payload
