from django.contrib import admin

from .models import Coupon, Order, OrderService


class OrderServiceInline(admin.TabularInline):
    model = OrderService
    extra = 0
    can_delete = False
    fields = ("tariff_name", "service_type", "config", "status", "price_per_month", "total_cost",
              "activation_date", "renewal_date")
    readonly_fields = ("tariff_name", "service_type", "config", "price_per_month", "total_cost")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "user_order_number", "status", "payment_method", "total_cost", "order_date")
    list_filter = ("status", "payment_method")
    search_fields = ("user__email", "id")
    readonly_fields = ("subtotal", "discount_amount", "total_cost")
    inlines = [OrderServiceInline]


@admin.register(OrderService)
class OrderServiceAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "tariff_name", "service_type", "status", "renewal_date")
    list_filter = ("status", "service_type")
    search_fields = ("user__email", "tariff_name")
    readonly_fields = ("price_per_month", "total_cost")


@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = ("code", "discount_percent", "used_count", "max_uses", "valid_until", "is_active")
    list_filter = ("is_active",)
    search_fields = ("code",)
