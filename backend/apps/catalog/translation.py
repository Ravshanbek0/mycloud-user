from modeltranslation.translator import TranslationOptions, register

from .models import ColocationAddon, Service, Tariff


@register(Service)
class ServiceTR(TranslationOptions):
    fields = ("name", "description")


@register(Tariff)
class TariffTR(TranslationOptions):
    # `name` tarjima qilinmaydi: u URL'da identifikator sifatida ishlatiladi
    fields = ("description", "properties")


@register(ColocationAddon)
class AddonTR(TranslationOptions):
    fields = ("name", "description")
