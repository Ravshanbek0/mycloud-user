"""Buyurtma biznes-mantiqi. View'lar faqat shu funksiyalarni chaqiradi."""
import calendar
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import F, Max, Sum
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import User
from apps.catalog.models import Plan
from apps.catalog.pricing import price_config
from apps.core.exceptions import Conflict

from .models import Coupon, Order, OrderService

MONEY = Decimal("0.01")


def add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    year, month = d.year + month // 12, month % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def ensure_can_order(user) -> None:
    if settings.REQUIRE_VERIFIED_EMAIL_FOR_ORDERS and not user.is_email_verified:
        raise PermissionDenied("Buyurtma berish uchun avval email manzilingizni tasdiqlang.")


def get_valid_coupon(code: str | None, lock=False) -> Coupon | None:
    if not code:
        return None
    qs = Coupon.objects.select_for_update() if lock else Coupon.objects
    coupon = qs.filter(code__iexact=code.strip()).first()
    if not coupon or not coupon.is_usable():
        raise ValidationError({"coupon": "Kupon yaroqsiz yoki muddati tugagan."})
    return coupon


def _next_number(user) -> int:
    # Foydalanuvchi qatorini qulflab, parallel so'rovlarda raqam takrorlanishining oldini olamiz
    User.objects.select_for_update().filter(pk=user.pk).first()
    last = Order.objects.filter(user=user).aggregate(m=Max("user_order_number"))["m"] or 0
    return last + 1


def recalculate(order: Order) -> Order:
    from apps.billing.services import sync_invoice_with_order

    subtotal = (
        order.order_services.exclude(status=OrderService.Status.CANCELED).aggregate(s=Sum("total_cost"))["s"]
        or Decimal("0")
    )
    discount = Decimal("0")
    if order.coupon_id:
        discount = (subtotal * order.coupon.discount_percent / Decimal(100)).quantize(MONEY, ROUND_HALF_UP)
    order.subtotal, order.discount_amount, order.total_cost = subtotal, discount, subtotal - discount
    order.save(update_fields=["subtotal", "discount_amount", "total_cost", "updated_at"])
    sync_invoice_with_order(order)
    return order


@transaction.atomic
def create_order(user, *, payment_method, reason="", notes="", coupon_code=None) -> Order:
    from apps.billing.services import create_invoice_for_order

    ensure_can_order(user)
    coupon = get_valid_coupon(coupon_code, lock=True)
    order = Order.objects.create(
        user=user, user_order_number=_next_number(user), payment_method=payment_method,
        reason=reason, notes=notes, coupon=coupon,
    )
    if coupon:
        Coupon.objects.filter(pk=coupon.pk).update(used_count=F("used_count") + 1)
    create_invoice_for_order(order)
    return order


@transaction.atomic
def add_service(order: Order, plan: Plan, raw_config: dict) -> OrderService:
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != Order.Status.PENDING:
        raise Conflict("Faqat to'lanmagan buyurtmaga xizmat qo'shish mumkin.")
    priced = price_config(plan, raw_config)
    service = OrderService.objects.create(
        order=order, user=order.user, plan=plan, service_type=priced.kind, config=priced.config,
        tariff_name=plan.tariff.name, period_months=plan.period_months,
        price_per_month=priced.monthly_price, total_cost=priced.total(plan.period_months),
    )
    recalculate(order)
    return service


@transaction.atomic
def checkout(user, *, payment_method, notes="", reason="", coupon_code=None) -> Order:
    """Savatdagi barcha mahsulotlardan bitta tranzaksiyada buyurtma yaratadi va savatni tozalaydi."""
    from apps.cart.models import Cart, CartItem

    cart = Cart.objects.select_for_update().filter(user=user).first()
    items = list(CartItem.objects.filter(cart=cart).select_related("plan__tariff")) if cart else []
    if not items:
        raise ValidationError({"detail": "Savat bo'sh."})

    order = create_order(user, payment_method=payment_method, notes=notes, reason=reason, coupon_code=coupon_code)
    for item in items:
        if not (item.plan.is_active and item.plan.tariff.is_active):
            raise ValidationError({"detail": f"'{item.plan}' tarifi endi mavjud emas. Savatdan olib tashlang."})
        # Narx savatdagi saqlangan qiymatdan emas, joriy katalogdan qayta hisoblanadi
        add_service(order, item.plan, item.configs.get("_clean", item.configs))
    CartItem.objects.filter(cart=cart).delete()
    order.refresh_from_db()
    return order


@transaction.atomic
def cancel_service(service: OrderService) -> OrderService:
    from apps.billing.models import Invoice

    service = OrderService.objects.select_for_update().select_related("order").get(pk=service.pk)
    if service.status != OrderService.Status.PENDING:
        raise Conflict("Faqat to'lanmagan (kutilayotgan) xizmatni bekor qilish mumkin.")
    service.status = OrderService.Status.CANCELED
    service.save(update_fields=["status", "updated_at"])

    order = service.order
    recalculate(order)
    if not order.order_services.exclude(status=OrderService.Status.CANCELED).exists():
        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status", "updated_at"])
        Invoice.objects.filter(order=order, status=Invoice.Status.UNPAID).update(status=Invoice.Status.CANCELLED)
    return service


@transaction.atomic
def cancel_order(order: Order) -> Order:
    for service in order.order_services.filter(status=OrderService.Status.PENDING):
        cancel_service(service)
    order.refresh_from_db()
    if order.status != Order.Status.CANCELLED:
        raise Conflict("Buyurtmada faol xizmatlar bor, uni to'liq bekor qilib bo'lmaydi.")
    return order


def activate_order(order: Order) -> None:
    """To'lov tasdiqlangach chaqiriladi (billing.services ichidagi tranzaksiya doirasida)."""
    today = timezone.localdate()
    order.status = Order.Status.PAID
    order.save(update_fields=["status", "updated_at"])
    for service in order.order_services.filter(status=OrderService.Status.PENDING):
        service.status = OrderService.Status.ACTIVE
        service.activation_date = today
        service.renewal_date = add_months(today, service.period_months)
        service.save(update_fields=["status", "activation_date", "renewal_date", "updated_at"])
