from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Order, OrderService
from .serializers import (
    AutoRenewSerializer,
    CouponValidateSerializer,
    OrderCreateSerializer,
    OrderSerializer,
    OrderServiceCreateSerializer,
    OrderServiceDetailSerializer,
    OrderServiceListSerializer,
    OrderWithServicesSerializer,
    RenewSerializer,
)


def own_orders(user):
    if not user.is_authenticated:  # swagger sxema generatsiyasi
        return Order.objects.none()
    return Order.objects.filter(user=user).select_related("invoice", "coupon", "renewal_of")


def own_services(user):
    if not user.is_authenticated:
        return OrderService.objects.none()
    return OrderService.objects.filter(user=user).select_related("order", "plan__tariff")


class OrderCreateView(APIView):
    """POST /orders/auth-user-order/create/ — bo'sh buyurtma (eski oqim). Tavsiya: /orders/checkout/"""

    @extend_schema(request=OrderCreateSerializer, responses=OrderSerializer)
    def post(self, request):
        s = OrderCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        order = services.create_order(request.user, payment_method=d["payment_method"], reason=d["reason"],
                                      notes=d["notes"], coupon_code=d.get("coupon"))
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class CheckoutView(APIView):
    """POST /orders/checkout/ — savatdan atomik buyurtma + hisob-faktura."""

    @extend_schema(request=OrderCreateSerializer, responses=OrderWithServicesSerializer)
    def post(self, request):
        s = OrderCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        order = services.checkout(request.user, payment_method=d["payment_method"], notes=d["notes"],
                                  reason=d["reason"], coupon_code=d.get("coupon"))
        order = own_orders(request.user).prefetch_related("order_services__plan").get(pk=order.pk)
        return Response(OrderWithServicesSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderListView(generics.ListAPIView):
    serializer_class = OrderSerializer
    filterset_fields = ("status", "payment_method")
    ordering_fields = ("order_date", "total_cost")

    def get_queryset(self):
        return own_orders(self.request.user)


class OrderWithServicesView(generics.RetrieveAPIView):
    serializer_class = OrderWithServicesSerializer

    def get_queryset(self):
        return own_orders(self.request.user).prefetch_related("order_services__plan", "order_services__order")


class OrderCancelView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request, pk):
        order = services.cancel_order(get_object_or_404(own_orders(request.user), pk=pk))
        return Response(OrderSerializer(order).data)


class CouponValidateView(APIView):
    """POST /orders/coupons/validate/ {code} -> {code, discount_percent}"""

    @extend_schema(request=CouponValidateSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = CouponValidateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        coupon = services.get_valid_coupon(s.validated_data["code"])
        return Response({"code": coupon.code, "discount_percent": coupon.discount_percent})


class OrderServiceCreateView(APIView):
    """POST /order-services/auth-user-order-service/create/ {order, plan, <type>_config}"""

    @extend_schema(request=OrderServiceCreateSerializer, responses=OrderServiceDetailSerializer)
    def post(self, request):
        s = OrderServiceCreateSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        d = s.validated_data
        service = services.add_service(d["order"], d["plan"], d["raw_config"])
        return Response(OrderServiceDetailSerializer(service).data, status=status.HTTP_201_CREATED)


class OrderServiceListView(generics.ListAPIView):
    serializer_class = OrderServiceListSerializer
    filterset_fields = ("status", "service_type", "order")
    search_fields = ("tariff_name",)
    ordering_fields = ("created_at", "renewal_date", "total_cost")

    def get_queryset(self):
        return own_services(self.request.user)


class OrderServiceDetailView(generics.RetrieveAPIView):
    serializer_class = OrderServiceDetailSerializer

    def get_queryset(self):
        return own_services(self.request.user)


class OrderServiceCancelView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request, pk):
        service = services.cancel_service(get_object_or_404(own_services(request.user), pk=pk))
        return Response(OrderServiceDetailSerializer(service).data)


class OrderServiceRenewView(APIView):
    """
    GET  /order-services/auth-user-order-service/<pk>/renew/ -> uzaytirish variantlari (davr va narx)
    POST /order-services/auth-user-order-service/<pk>/renew/ {period_months, pay_from_balance}
         -> uzaytirish buyurtmasi + hisob-faktura (pay_from_balance=true bo'lsa darhol to'lanadi)
    """

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def get(self, request, pk):
        service = get_object_or_404(own_services(request.user), pk=pk)
        return Response({"options": services.renewal_options(service)})

    @extend_schema(request=RenewSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request, pk):
        service = get_object_or_404(own_services(request.user), pk=pk)
        s = RenewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        pay_now = s.validated_data["pay_from_balance"]
        order = services.create_renewal(
            service, period_months=s.validated_data["period_months"], pay_now=pay_now,
            payment_method="balance" if pay_now else "click",
        )
        service.refresh_from_db()
        return Response({
            "order": OrderSerializer(own_orders(request.user).get(pk=order.pk)).data,
            "service": OrderServiceDetailSerializer(service).data,
        }, status=status.HTTP_201_CREATED)


class OrderServiceAutoRenewView(APIView):
    """POST /order-services/auth-user-order-service/<pk>/auto-renew/ {enabled: bool}"""

    @extend_schema(request=AutoRenewSerializer, responses=OrderServiceDetailSerializer)
    def post(self, request, pk):
        service = get_object_or_404(own_services(request.user), pk=pk)
        s = AutoRenewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        service = services.set_auto_renew(service, s.validated_data["enabled"])
        return Response(OrderServiceDetailSerializer(service).data)
