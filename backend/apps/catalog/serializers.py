from rest_framework import serializers

from .models import ColocationAddon, OperatingSystem, Plan, Service, Tariff


class PlanSerializer(serializers.ModelSerializer):
    tariff_name = serializers.CharField(source="tariff.name", read_only=True)
    tariff_kind = serializers.CharField(source="tariff.kind", read_only=True)
    discounted_monthly_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total_price = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = Plan
        fields = ("id", "tariff", "tariff_name", "tariff_kind", "period_months", "monthly_price",
                  "discount", "discounted_monthly_price", "total_price")


class TariffShortSerializer(serializers.ModelSerializer):
    starting_price = serializers.SerializerMethodField()

    class Meta:
        model = Tariff
        fields = ("id", "name", "kind", "description", "properties", "rating", "starting_price")

    def get_starting_price(self, obj):
        prices = [p.discounted_monthly_price for p in obj.plans.all() if p.is_active]
        return str(min(prices)) if prices else None


class ServiceWithTariffsSerializer(serializers.ModelSerializer):
    tariffs = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = ("id", "name", "description", "tariffs")

    def get_tariffs(self, obj):
        active = [t for t in obj.tariffs.all() if t.is_active]
        return TariffShortSerializer(active, many=True).data


class TariffWithPlansSerializer(serializers.ModelSerializer):
    plans = serializers.SerializerMethodField()
    service_name = serializers.CharField(source="service.name", read_only=True)

    class Meta:
        model = Tariff
        fields = ("id", "name", "kind", "description", "properties", "rating", "specs",
                  "service", "service_name", "plans")

    def get_plans(self, obj):
        return PlanSerializer([p for p in obj.plans.all() if p.is_active], many=True).data


class OperatingSystemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OperatingSystem
        fields = ("id", "name", "family", "version", "monthly_price")


class ColocationAddonSerializer(serializers.ModelSerializer):
    class Meta:
        model = ColocationAddon
        fields = ("id", "name", "description", "monthly_price")
