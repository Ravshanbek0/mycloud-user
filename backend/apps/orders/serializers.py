from rest_framework import serializers

from apps.catalog.models import Plan, Tariff
from apps.catalog.serializers import PlanSerializer

from .models import Order, OrderService, PaymentMethod

CONFIG_FIELDS = {
    Tariff.Kind.HOSTING: "hosting_config",
    Tariff.Kind.VPS: "vps_config",
    Tariff.Kind.VDS: "vds_config",
    Tariff.Kind.COLOCATION: "colocation_config",
}


class FrozenPlanSerializer(serializers.Serializer):
    """Buyurtma paytidagi narxlar (frontend `service.plan.*` ni o'qiydi)."""

    def to_representation(self, s: OrderService):
        return {
            "id": s.plan_id,
            "tariff_name": s.tariff_name,
            "period_months": s.period_months,
            "discount": s.plan.discount,
            "monthly_price": str(s.plan.monthly_price),
            "discounted_monthly_price": str(s.price_per_month),
        }


class OrderServiceListSerializer(serializers.ModelSerializer):
    plan = FrozenPlanSerializer(source="*", read_only=True)
    user_order_number = serializers.IntegerField(source="order.user_order_number", read_only=True)

    class Meta:
        model = OrderService
        fields = ("id", "order", "user_order_number", "status", "service_type", "plan", "price_per_month",
                  "total_cost", "activation_date", "renewal_date", "created_at")


class OrderServiceDetailSerializer(serializers.ModelSerializer):
    plan_detail = FrozenPlanSerializer(source="*", read_only=True)
    user_order_number = serializers.IntegerField(source="order.user_order_number", read_only=True)
    hosting_config = serializers.SerializerMethodField()
    vps_config = serializers.SerializerMethodField()
    vds_config = serializers.SerializerMethodField()
    colocation_config = serializers.SerializerMethodField()

    class Meta:
        model = OrderService
        fields = ("id", "order", "user_order_number", "plan", "plan_detail", "status", "service_type",
                  "invoice_option", "price_per_month", "total_cost", "activation_date", "renewal_date",
                  "hosting_config", "vps_config", "vds_config", "colocation_config", "created_at")

    def _cfg(self, obj, kind):
        return obj.config if obj.service_type == kind else None

    def get_hosting_config(self, obj):
        return self._cfg(obj, Tariff.Kind.HOSTING)

    def get_vps_config(self, obj):
        return self._cfg(obj, Tariff.Kind.VPS)

    def get_vds_config(self, obj):
        return self._cfg(obj, Tariff.Kind.VDS)

    def get_colocation_config(self, obj):
        return self._cfg(obj, Tariff.Kind.COLOCATION)


class OrderServiceCreateSerializer(serializers.Serializer):
    order = serializers.PrimaryKeyRelatedField(queryset=Order.objects.all())
    plan = serializers.PrimaryKeyRelatedField(queryset=Plan.objects.filter(is_active=True, tariff__is_active=True))
    hosting_config = serializers.DictField(required=False)
    vps_config = serializers.DictField(required=False)
    vds_config = serializers.DictField(required=False)
    colocation_config = serializers.DictField(required=False)

    def validate_order(self, order):
        if order.user_id != self.context["request"].user.id:
            # Boshqa foydalanuvchi buyurtmasi mavjudligini ham oshkor qilmaymiz
            raise serializers.ValidationError("Buyurtma topilmadi.")
        return order

    def validate(self, attrs):
        raw = {}
        for field in CONFIG_FIELDS.values():
            raw.update(attrs.pop(field, None) or {})
        attrs["raw_config"] = raw
        return attrs


class InvoiceShortSerializer(serializers.Serializer):
    def to_representation(self, order):
        inv = getattr(order, "invoice", None)
        return {"id": inv.id, "number": inv.number, "status": inv.status, "total": str(inv.total)} if inv else None


class OrderSerializer(serializers.ModelSerializer):
    invoice = InvoiceShortSerializer(source="*", read_only=True)
    coupon = serializers.CharField(source="coupon.code", read_only=True, default=None)

    class Meta:
        model = Order
        fields = ("id", "user_order_number", "status", "payment_method", "reason", "notes", "coupon",
                  "subtotal", "discount_amount", "total_cost", "order_date", "invoice")


class OrderWithServicesSerializer(OrderSerializer):
    order_services = OrderServiceListSerializer(many=True, read_only=True)

    class Meta(OrderSerializer.Meta):
        fields = OrderSerializer.Meta.fields + ("order_services",)


class OrderCreateSerializer(serializers.Serializer):
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=255, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    coupon = serializers.CharField(required=False, allow_blank=True, allow_null=True)


class CouponValidateSerializer(serializers.Serializer):
    code = serializers.CharField()
