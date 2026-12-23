from django.contrib import admin
from modeltranslation.admin import TranslationAdmin, TranslationTabularInline

from .models import ColocationAddon, OperatingSystem, Plan, Service, Tariff


class PlanInline(admin.TabularInline):
    model = Plan
    extra = 0
    fields = ("period_months", "monthly_price", "discount", "is_active")


class TariffInline(TranslationTabularInline):
    model = Tariff
    extra = 0
    fields = ("name", "kind", "rating", "position", "is_active")
    show_change_link = True


@admin.register(Service)
class ServiceAdmin(TranslationAdmin):
    list_display = ("name", "position", "is_active")
    list_editable = ("position", "is_active")
    inlines = [TariffInline]


@admin.register(Tariff)
class TariffAdmin(TranslationAdmin):
    list_display = ("name", "service", "kind", "rating", "is_active")
    list_filter = ("service", "kind", "is_active")
    search_fields = ("name",)
    inlines = [PlanInline]


@admin.register(OperatingSystem)
class OSAdmin(admin.ModelAdmin):
    list_display = ("name", "version", "family", "monthly_price", "is_active")
    list_filter = ("family", "is_active")


@admin.register(ColocationAddon)
class AddonAdmin(TranslationAdmin):
    list_display = ("name", "monthly_price", "is_active")
