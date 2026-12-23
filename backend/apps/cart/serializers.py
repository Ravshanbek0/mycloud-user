from django.db import transaction
from rest_framework import serializers

from apps.catalog.models import Plan
from apps.catalog.pricing import display_configs, price_config
from apps.catalog.serializers import PlanSerializer

from .models import MAX_CART_ITEMS, Cart, CartItem


class CartItemSerializer(serializers.ModelSerializer):
    plan = serializers.PrimaryKeyRelatedField(queryset=Plan.objects.filter(is_active=True, tariff__is_active=True))
    plan_detail = PlanSerializer(source="plan", read_only=True)
    configs = serializers.JSONField(required=False, default=dict)

    class Meta:
        model = CartItem
        fields = ("id", "cart", "plan", "plan_detail", "configs", "price_per_month", "total_price", "created_at")
        # `cart` frontend tomonidan `cart: 1` deb qattiq yoziladi — e'tiborga olinmaydi
        read_only_fields = ("id", "cart", "price_per_month", "total_price", "created_at")

    def validate_configs(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("configs obyekt bo'lishi kerak.")
        return value

    def validate(self, attrs):
        plan = attrs.get("plan") or self.instance.plan
        raw = attrs.get("configs")
        if raw is None or (self.instance and "configs" not in attrs):
            raw = self.instance.configs if self.instance else {}
        elif self.instance:
            raw = {**self.instance.configs, **raw}
        priced = price_config(plan, raw)
        attrs["configs"] = {"_clean": priced.config, **display_configs(plan, priced)}
        attrs["price_per_month"] = priced.monthly_price
        attrs["total_price"] = priced.total(plan.period_months)
        return attrs

    @transaction.atomic
    def create(self, validated):
        cart, _ = Cart.objects.select_for_update().get_or_create(user=self.context["request"].user)
        if cart.items.count() >= MAX_CART_ITEMS:
            raise serializers.ValidationError({"detail": f"Savatda {MAX_CART_ITEMS} tadan ortiq mahsulot bo'lishi mumkin emas."})
        return CartItem.objects.create(cart=cart, **validated)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["configs"] = {k: v for k, v in (instance.configs or {}).items() if k != "_clean"}
        return data


class CartSerializer(serializers.ModelSerializer):
    items_count = serializers.IntegerField(source="items.count", read_only=True)
    total_monthly = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    currency = serializers.CharField(source="user.currency", read_only=True)

    class Meta:
        model = Cart
        fields = ("id", "items_count", "total_monthly", "total", "currency", "created_at", "updated_at")
