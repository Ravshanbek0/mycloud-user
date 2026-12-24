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
    if order.order_services.exclude(status=OrderService.Status.CANCELED).exists():
        recalculate(order)
    else:
        # Oxirgi xizmat bekor qilindi: summalarni nolga tushirmaymiz — bekor qilingan buyurtma va
        # hisob-faktura tarixda asl summasi bilan qoladi.
        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status", "updated_at"])
        Invoice.objects.filter(order=order, status=Invoice.Status.UNPAID).update(status=Invoice.Status.CANCELLED)
        # To'lanmay bekor qilingan buyurtma kupon limitini band qilib turmasin
        if order.coupon_id:
            Coupon.objects.filter(pk=order.coupon_id, used_count__gt=0).update(used_count=F("used_count") - 1)
    return service


@transaction.atomic
def cancel_order(order: Order) -> Order:
    if order.renewal_of_id:
        return _cancel_renewal_order(order)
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
    if order.renewal_of_id:
        _extend_service(order)
        return
    for service in order.order_services.filter(status=OrderService.Status.PENDING):
        service.status = OrderService.Status.ACTIVE
        service.activation_date = today
        service.renewal_date = add_months(today, service.period_months)
        service.save(update_fields=["status", "activation_date", "renewal_date", "updated_at"])


# --------------------------------------------------------------------------- uzaytirish
RENEWABLE = (OrderService.Status.ACTIVE, OrderService.Status.EXPIRED)


def renewal_options(service: OrderService) -> list[dict]:
    """Xizmatni uzaytirish variantlari: shu tarifning faol davrlari, joriy katalog narxida."""
    tariff = service.plan.tariff
    if not tariff.is_active:
        return []
    options = []
    for plan in Plan.objects.filter(tariff=tariff, is_active=True).order_by("period_months"):
        try:
            priced = price_config(plan, service.config)
        except ValidationError:
            continue  # masalan, xizmatdagi OT yoki qo'shimcha endi faol emas
        options.append({
            "plan": plan.id, "period_months": plan.period_months, "discount": plan.discount,
            "monthly_price": str(priced.monthly_price), "total": str(priced.total(plan.period_months)),
        })
    return options


def pending_renewal(service: OrderService) -> Order | None:
    return (
        Order.objects.filter(renewal_of=service, status=Order.Status.PENDING)
        .select_related("invoice").order_by("-id").first()
    )


def _cancel_renewal_order(order: Order) -> Order:
    from apps.billing.models import Invoice

    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != Order.Status.PENDING:
        raise Conflict("Faqat to'lanmagan uzaytirish buyurtmasini bekor qilish mumkin.")
    order.status = Order.Status.CANCELLED
    order.save(update_fields=["status", "updated_at"])
    Invoice.objects.filter(order=order, status=Invoice.Status.UNPAID).update(status=Invoice.Status.CANCELLED)
    return order


@transaction.atomic
def create_renewal(service: OrderService, *, period_months: int, payment_method: str = "balance",
                   pay_now: bool = False) -> Order:
    """
    Xizmatni uzaytirish uchun buyurtma + hisob-faktura yaratadi. To'langach (`activate_order`)
    xizmatning `renewal_date` sanasi `period_months` oyga suriladi.

    Bitta xizmatda bir vaqtda faqat bitta to'lanmagan uzaytirish bo'ladi: yangisi eskisini bekor qiladi.
    `pay_now=True` — darhol balansdan to'lanadi; mablag' yetmasa (402) hech narsa saqlanmaydi.
    """
    from apps.billing.services import create_invoice_for_order, pay_invoice_from_balance

    service = OrderService.objects.select_for_update().select_related("plan__tariff").get(pk=service.pk)
    if service.status not in RENEWABLE:
        raise Conflict("Faqat faol yoki muddati tugagan xizmatni uzaytirish mumkin.")
    option = next((o for o in renewal_options(service) if o["period_months"] == period_months), None)
    if option is None:
        raise ValidationError({"period_months": "Bu muddat uchun tarif mavjud emas."})

    for old in Order.objects.filter(renewal_of=service, status=Order.Status.PENDING):
        _cancel_renewal_order(old)

    total = Decimal(option["total"])
    order = Order.objects.create(
        user=service.user, user_order_number=_next_number(service.user), payment_method=payment_method,
        reason=f"Uzaytirish: {service.tariff_name} #{service.pk}", renewal_of=service,
        renewal_months=period_months, subtotal=total, total_cost=total,
    )
    create_invoice_for_order(order)
    if pay_now:
        pay_invoice_from_balance(order.invoice)
        order.refresh_from_db()
    return order


def _extend_service(order: Order) -> None:
    from apps.notifications.services import Kind, Level, notify

    service = OrderService.objects.select_for_update().get(pk=order.renewal_of_id)
    today = timezone.localdate()
    # Faol xizmat muddati oxiridan davom etadi; muddati o'tgan bo'lsa — bugundan boshlanadi
    base = service.renewal_date if service.renewal_date and service.renewal_date >= today else today
    service.renewal_date = add_months(base, order.renewal_months)
    service.status = OrderService.Status.ACTIVE
    service.activation_date = service.activation_date or today
    service.save(update_fields=["renewal_date", "status", "activation_date", "updated_at"])
    notify(service.user_id, Kind.SERVICE_RENEWED, level=Level.SUCCESS, link=f"/admin/order-services/{service.pk}",
           service=service.tariff_name, months=order.renewal_months, date=service.renewal_date.isoformat())


@transaction.atomic
def set_auto_renew(service: OrderService, enabled: bool) -> OrderService:
    service = OrderService.objects.select_for_update().get(pk=service.pk)
    if service.status == OrderService.Status.CANCELED:
        raise Conflict("Bekor qilingan xizmat uchun sozlamani o'zgartirib bo'lmaydi.")
    service.invoice_option = OrderService.InvoiceOption.AUTO if enabled else OrderService.InvoiceOption.MANUAL
    service.save(update_fields=["invoice_option", "updated_at"])
    return service
