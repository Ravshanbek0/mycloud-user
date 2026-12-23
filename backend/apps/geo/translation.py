from modeltranslation.translator import TranslationOptions, register

from .models import Country, District, Region


@register(Country)
class CountryTR(TranslationOptions):
    fields = ("name",)


@register(Region)
class RegionTR(TranslationOptions):
    fields = ("name",)


@register(District)
class DistrictTR(TranslationOptions):
    fields = ("name",)
