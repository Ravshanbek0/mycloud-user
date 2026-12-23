from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Cart, CartItem
from .serializers import CartItemSerializer, CartSerializer


def user_cart(user):
    cart, _ = Cart.objects.get_or_create(user=user)
    return cart


class CartView(APIView):
    """GET /shopping-cart/auth-user-cart/ — savat bo'lmasa avtomatik yaratiladi."""

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response(CartSerializer(user_cart(request.user)).data)


class CartCreateView(APIView):
    """POST /shopping-cart/auth-user-cart/create/ (idempotent)"""

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        cart, created = Cart.objects.get_or_create(user=request.user)
        return Response(CartSerializer(cart).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class CartClearView(APIView):
    """POST /shopping-cart/auth-user-cart/clear"""

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        CartItem.objects.filter(cart__user=request.user).delete()
        return Response(CartSerializer(user_cart(request.user)).data)


class OwnCartItemsMixin:
    serializer_class = CartItemSerializer

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return CartItem.objects.none()
        return CartItem.objects.filter(cart__user=self.request.user).select_related("plan__tariff")


class CartItemListView(OwnCartItemsMixin, generics.ListAPIView):
    pass


class CartItemCreateView(OwnCartItemsMixin, generics.CreateAPIView):
    pass


class CartItemUpdateView(OwnCartItemsMixin, generics.UpdateAPIView):
    http_method_names = ["patch", "put", "options"]


class CartItemDeleteView(OwnCartItemsMixin, generics.DestroyAPIView):
    pass
