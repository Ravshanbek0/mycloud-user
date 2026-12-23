from django.contrib import admin
from modeltranslation.admin import TranslationAdmin

from .models import Country, District, Region


@admin.register(Country)
class CountryAdmin(TranslationAdmin):
    list_display = ("name", "code", "phone_code")
    search_fields = ("name", "code")


@admin.register(Region)
class RegionAdmin(TranslationAdmin):
    list_display = ("name", "country")
    list_filter = ("country",)
    search_fields = ("name",)


@admin.register(District)
class DistrictAdmin(TranslationAdmin):
    list_display = ("name", "region")
    list_filter = ("region__country", "region")
    search_fields = ("name",)
