from django.contrib.auth import password_validation
from django.core.validators import RegexValidator
from django.db import transaction
from rest_framework import serializers

from apps.geo.models import Country, District, Region

from .models import IndividualProfile, LegalEntityProfile, User


class ZeroPaddedDigitsField(serializers.CharField):
    """
    Frontend raqamli qiymatlarni `parseFloat()` bilan yuboradi, natijada
    "0123456" -> 123456 bo'lib boshidagi nol yo'qoladi. Son kelsa — nol bilan to'ldiramiz.
    """

    def __init__(self, length, **kwargs):
        self.length = length
        super().__init__(max_length=length, **kwargs)

    def to_internal_value(self, data):
        if isinstance(data, float) and data.is_integer():
            data = int(data)
        if isinstance(data, int) and not isinstance(data, bool):
            data = str(data).zfill(self.length)
        return super().to_internal_value(data)


class UpperCaseCharField(serializers.CharField):
    def to_internal_value(self, data):
        return super().to_internal_value(data).upper()


class IndividualSerializer(serializers.ModelSerializer):
    JShShIR = ZeroPaddedDigitsField(14, source="jshshir")
    passport_number = ZeroPaddedDigitsField(7)
    passport_seria = UpperCaseCharField(max_length=2, validators=[RegexValidator(r"^[A-Z]{2}$", "Pasport seriyasi 2 ta lotin harfi bo'lishi kerak.")])

    class Meta:
        model = IndividualProfile
        fields = ("birthdate", "JShShIR", "passport_seria", "passport_number", "given_by", "passport_expire_date")


class LegalEntitySerializer(serializers.ModelSerializer):
    INN = ZeroPaddedDigitsField(9, source="inn")
    MFO = ZeroPaddedDigitsField(5, source="mfo")
    OKED = ZeroPaddedDigitsField(5, source="oked")

    class Meta:
        model = LegalEntityProfile
        fields = ("company_name", "bank_name", "account_number", "INN", "MFO", "OKED")


def _validate_geo(attrs, instance=None):
    country = attrs.get("country", getattr(instance, "country", None))
    region = attrs.get("city_region", getattr(instance, "city_region", None))
    district = attrs.get("district", getattr(instance, "district", None))
    if region and country and region.country_id != country.id:
        raise serializers.ValidationError({"city_region": "Viloyat tanlangan davlatga tegishli emas."})
    if district and region and district.region_id != region.id:
        raise serializers.ValidationError({"district": "Tuman tanlangan viloyatga tegishli emas."})


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    repeat_password = serializers.CharField(write_only=True, required=False)
    country = serializers.PrimaryKeyRelatedField(queryset=Country.objects.all())
    city_region = serializers.PrimaryKeyRelatedField(queryset=Region.objects.all())
    district = serializers.PrimaryKeyRelatedField(queryset=District.objects.all())
    individual_data = IndividualSerializer(required=False, write_only=True)
    legal_entity_data = LegalEntitySerializer(required=False, write_only=True)

    class Meta:
        model = User
        fields = (
            "id", "email", "password", "repeat_password", "user_type",
            "first_name", "last_name", "surname", "phone_1",
            "country", "city_region", "district", "address_1", "zip_code",
            "individual_data", "legal_entity_data",
        )
        extra_kwargs = {
            "surname": {"required": True, "allow_blank": False},
            "address_1": {"required": True, "allow_blank": False},
            "zip_code": {"required": True, "allow_blank": False},
        }

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Bu email bilan foydalanuvchi allaqachon mavjud.")
        return value

    def to_internal_value(self, data):
        # Frontend yuridik shaxs uchun ham bo'sh individual_data yuboradi (va aksincha) — olib tashlaymiz
        data = data.copy() if hasattr(data, "copy") else dict(data)
        if data.get("user_type") == User.UserType.LEGAL:
            data.pop("individual_data", None)
        else:
            data.pop("legal_entity_data", None)
        return super().to_internal_value(data)

    def validate(self, attrs):
        repeat = attrs.pop("repeat_password", None)
        if repeat is not None and repeat != attrs["password"]:
            raise serializers.ValidationError({"repeat_password": "Parollar mos kelmadi."})
        candidate = User(email=attrs["email"], first_name=attrs.get("first_name", ""), last_name=attrs.get("last_name", ""))
        password_validation.validate_password(attrs["password"], candidate)
        _validate_geo(attrs)

        if attrs.get("user_type") == User.UserType.LEGAL:
            if not attrs.get("legal_entity_data"):
                raise serializers.ValidationError({"legal_entity_data": "Yuridik shaxs ma'lumotlari majburiy."})
        elif not attrs.get("individual_data"):
            raise serializers.ValidationError({"individual_data": "Jismoniy shaxs ma'lumotlari majburiy."})
        return attrs

    @transaction.atomic
    def create(self, validated):
        individual = validated.pop("individual_data", None)
        legal = validated.pop("legal_entity_data", None)
        password = validated.pop("password")
        user = User.objects.create_user(password=password, **validated)
        if individual:
            IndividualProfile.objects.create(user=user, **individual)
        if legal:
            LegalEntityProfile.objects.create(user=user, **legal)
        return user


class ProfileSerializer(serializers.ModelSerializer):
    individual = IndividualSerializer(required=False, allow_null=True)
    legal_entity = LegalEntitySerializer(required=False, allow_null=True)
    country = serializers.PrimaryKeyRelatedField(queryset=Country.objects.all(), allow_null=True, required=False)
    city_region = serializers.PrimaryKeyRelatedField(queryset=Region.objects.all(), allow_null=True, required=False)
    district = serializers.PrimaryKeyRelatedField(queryset=District.objects.all(), allow_null=True, required=False)
    country_name = serializers.CharField(source="country.name", read_only=True, default=None)
    city_region_name = serializers.CharField(source="city_region.name", read_only=True, default=None)
    district_name = serializers.CharField(source="district.name", read_only=True, default=None)

    class Meta:
        model = User
        fields = (
            "id", "email", "user_type", "first_name", "last_name", "surname", "gender", "currency",
            "phone_1", "phone_2", "country", "country_name", "city_region", "city_region_name",
            "district", "district_name", "address_1", "address_2", "zip_code", "avatar",
            "is_email_verified", "date_joined", "individual", "legal_entity",
        )
        # Email va shaxs turini o'zgartirish alohida (tasdiqlanadigan) jarayon talab qiladi
        read_only_fields = ("id", "email", "user_type", "is_email_verified", "date_joined")

    def to_internal_value(self, data):
        """Frontend PATCH'da `"individual.birthdate": "..."` ko'rinishidagi kalitlarni yuboradi."""
        if hasattr(data, "items") and any("." in k for k in data.keys()):
            nested = {}
            for key, value in data.items():
                if "." in key:
                    parent, child = key.split(".", 1)
                    nested.setdefault(parent, {})[child] = value
                else:
                    nested[key] = value
            data = nested
        return super().to_internal_value(data)

    def validate(self, attrs):
        _validate_geo(attrs, self.instance)
        return attrs

    @transaction.atomic
    def update(self, instance, validated):
        individual = validated.pop("individual", None)
        legal = validated.pop("legal_entity", None)
        instance = super().update(instance, validated)

        if individual and instance.user_type == User.UserType.INDIVIDUAL:
            self._upsert(IndividualProfile, instance, "individual", individual)
        if legal and instance.user_type == User.UserType.LEGAL:
            self._upsert(LegalEntityProfile, instance, "legal_entity", legal)
        return instance

    @staticmethod
    def _upsert(model, user, attr, data):
        # Profil bo'lmasa yangisi yaratiladi; full_clean barcha majburiy maydonlarni tekshiradi
        obj = getattr(user, attr) if hasattr(user, attr) else model(user=user)
        for key, value in data.items():
            setattr(obj, key, value)
        obj.full_clean()
        obj.save()


class BalanceSerializer(serializers.Serializer):
    balance = serializers.DecimalField(max_digits=14, decimal_places=2)
    currency = serializers.CharField()


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()


class VerifyEmailSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    repeat_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "Joriy parol noto'g'ri."})
        if attrs["new_password"] != attrs["repeat_password"]:
            raise serializers.ValidationError({"repeat_password": "Yangi parollar mos kelmadi."})
        password_validation.validate_password(attrs["new_password"], user)
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()
