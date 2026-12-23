from rest_framework import serializers

from apps.orders.serializers import OrderServiceListSerializer

from .models import Invoice, Transaction


class InvoiceSerializer(serializers.ModelSerializer):
    order_number = serializers.IntegerField(source="order.user_order_number", read_only=True)
    payment_method = serializers.CharField(source="order.payment_method", read_only=True)
    items = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = ("id", "number", "status", "currency", "subtotal", "discount", "total", "invoice_date",
                  "due_date", "paid_at", "paid_via", "order", "order_number", "payment_method", "items")

    def get_items(self, obj):
        services = obj.order.order_services.exclude(status="canceled").select_related("order", "plan")
        return OrderServiceListSerializer(services, many=True).data


class InvoicePaySerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=["balance", "click", "payme", "bank_transaction"])


class TopUpSerializer(serializers.Serializer):
    MIN_AMOUNT = 1_000
    MAX_AMOUNT = 100_000_000

    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=MIN_AMOUNT, max_value=MAX_AMOUNT)
    method = serializers.ChoiceField(choices=["click", "payme"])


class TransactionSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.number", read_only=True, default=None)
    # Frontend (payments sahifasi) `type: incoming|outgoing` va `date` kutadi
    type = serializers.CharField(source="direction", read_only=True)
    date = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Transaction
        fields = ("id", "kind", "type", "direction", "status", "amount", "balance_after", "provider",
                  "description", "invoice", "invoice_number", "date", "created_at")
