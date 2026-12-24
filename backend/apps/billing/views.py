from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import Order, OrderService

from . import services
from .models import Invoice, Transaction
from .providers import checkout_url, demo_mode, ensure_provider_configured, provider_checkout_url
from .serializers import InvoicePaySerializer, InvoiceSerializer, TopUpSerializer, TransactionSerializer


class InvoiceListView(generics.ListAPIView):
    """GET /billing/invoices/?status=unpaid|paid|cancelled"""

    serializer_class = InvoiceSerializer
    filterset_fields = ("status",)
    search_fields = ("number",)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Invoice.objects.none()
        return Invoice.objects.filter(user=self.request.user).select_related("order__renewal_of")


class InvoiceDetailView(generics.RetrieveAPIView):
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Invoice.objects.none()
        return Invoice.objects.filter(user=self.request.user).select_related("order__renewal_of")


class InvoicePayView(APIView):
    """
    POST /billing/invoices/<id>/pay/ {method}
      balance          -> darhol to'lanadi, xizmatlar faollashadi
      click | payme    -> {"redirect_url": ...} (provayder sozlangan bo'lsa)
      bank_transaction -> rekvizitlar; admin to'lovni qo'lda tasdiqlaydi
    """

    @extend_schema(request=InvoicePaySerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request, pk):
        invoice = get_object_or_404(Invoice.objects.filter(user=request.user), pk=pk)
        s = InvoicePaySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        method = s.validated_data["method"]
        if method == "balance":
            invoice = services.pay_invoice_from_balance(invoice)
            return Response({"detail": "To'lov qabul qilindi.", "invoice": InvoiceSerializer(invoice).data})
        if invoice.status != Invoice.Status.UNPAID:
            return Response({"detail": "Hisob-faktura to'lanishi mumkin bo'lgan holatda emas."}, status=409)
        if method == "bank_transaction":
            return Response({
                "detail": "Bank orqali to'lang. To'lov tasdiqlangach xizmat faollashadi.",
                "requisites": getattr(settings, "BANK_REQUISITES", "") or "Rekvizitlar uchun qo'llab-quvvatlashga murojaat qiling.",
                "payment_purpose": f"{invoice.number} hisob-faktura bo'yicha to'lov",
                "amount": str(invoice.total),
            })
        return Response({"redirect_url": checkout_url(invoice, method)})


class TransactionListView(generics.ListAPIView):
    """GET /billing/transactions/?direction=incoming|outgoing  (yoki ?type=...)"""

    serializer_class = TransactionSerializer
    filterset_fields = ("direction", "kind", "status")
    search_fields = ("description",)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Transaction.objects.none()
        qs = Transaction.objects.filter(user=self.request.user).select_related("invoice")
        legacy_type = self.request.query_params.get("type")
        if legacy_type in ("incoming", "outgoing"):
            qs = qs.filter(direction=legacy_type)
        return qs


class TopUpView(APIView):
    """
    POST /billing/top-up/ {amount, method: click|payme} -> {redirect_url, transaction_id}

    `pending` deposit tranzaksiyasi yaratiladi; balans faqat provayder to'lovni tasdiqlaganda
    (callback, BE-01) yoki admin qo'lda tasdiqlaganda oshadi. Provayder sozlanmagan bo'lsa 503
    va hech qanday yozuv yaratilmaydi.
    """

    @extend_schema(request=TopUpSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = TopUpSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        amount, method = s.validated_data["amount"], s.validated_data["method"]
        ensure_provider_configured(method)
        tx = Transaction.objects.create(
            user=request.user, kind=Transaction.Kind.DEPOSIT, direction=Transaction.Direction.INCOMING,
            status=Transaction.Status.PENDING, amount=amount, provider=method,
            description="Balansni to'ldirish",
        )
        url = provider_checkout_url(method, amount, account_key="topup_id", account_id=tx.pk,
                                    return_path="/admin/payments", user_id=request.user.pk)
        return Response({"redirect_url": url, "transaction_id": tx.pk}, status=201)


class BillingSummaryView(APIView):
    """GET /billing/summary/ — to'lovlar sahifasidagi balans kartasi uchun.

    Kirim/chiqim faqat balansni o'zgartirgan, bajarilgan tranzaksiyalardan hisoblanadi:
    Click/Payme orqali to'g'ridan-to'g'ri to'langan hisob-faktura (balance_after=NULL) balansdan
    yechilmagan, shuning uchun "jami chiqim"ga qo'shilsa kirim − chiqim ≠ balans bo'lib qolardi.
    """

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def get(self, request):
        totals = Transaction.objects.filter(
            user=request.user, status=Transaction.Status.COMPLETED, balance_after__isnull=False,
        ).aggregate(
            income=Sum("amount", filter=Q(direction=Transaction.Direction.INCOMING)),
            expenses=Sum("amount", filter=Q(direction=Transaction.Direction.OUTGOING)),
        )
        q = Decimal("0.01")
        return Response({
            "balance": str(request.user.balance),
            "currency": request.user.currency,
            "total_income": str(Decimal(totals["income"] or 0).quantize(q)),
            "total_expenses": str(Decimal(totals["expenses"] or 0).quantize(q)),
            "payment_demo": demo_mode(),
        })


class DashboardSummaryView(APIView):
    """GET /dashboard/summary/ — bosh sahifadagi statistik kartalar uchun."""

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from apps.support.models import Ticket

        user = request.user
        soon = timezone.localdate() + timedelta(days=14)
        svc = OrderService.objects.filter(user=user).aggregate(
            total=Count("id", filter=~Q(status=OrderService.Status.CANCELED)),
            active=Count("id", filter=Q(status=OrderService.Status.ACTIVE)),
            expiring=Count("id", filter=Q(status=OrderService.Status.ACTIVE, renewal_date__lte=soon)),
        )
        inv = Invoice.objects.filter(user=user).aggregate(
            count=Count("id", filter=~Q(status=Invoice.Status.CANCELLED)),
            paid=Count("id", filter=Q(status=Invoice.Status.PAID)),
            unpaid=Count("id", filter=Q(status=Invoice.Status.UNPAID)),
            unpaid_amount=Sum("total", filter=Q(status=Invoice.Status.UNPAID)),
        )
        inv["total"] = inv.pop("count")
        tk = Ticket.objects.filter(user=user).aggregate(
            total=Count("id"),
            open=Count("id", filter=Q(status__in=[Ticket.Status.OPEN, Ticket.Status.ANSWERED])),
            pending=Count("id", filter=Q(status=Ticket.Status.PENDING)),
        )
        recent = (
            OrderService.objects.filter(user=user).select_related("order").order_by("-created_at")[:5]
        )
        return Response({
            "balance": str(user.balance),
            "currency": user.currency,
            "orders": svc,
            "invoices": {**inv, "unpaid_amount": str(Decimal(inv["unpaid_amount"] or 0).quantize(Decimal("0.01")))},
            "tickets": tk,
            "recent_orders": [
                {"id": s.id, "order": s.order.user_order_number, "product": s.tariff_name,
                 "date": s.created_at.date(), "status": s.status, "amount": str(s.total_cost)}
                for s in recent
            ],
            "pending_orders": Order.objects.filter(user=user, status=Order.Status.PENDING).count(),
        })
