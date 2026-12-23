from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import IndividualProfile, LegalEntityProfile, User


class IndividualInline(admin.StackedInline):
    model = IndividualProfile
    can_delete = False


class LegalInline(admin.StackedInline):
    model = LegalEntityProfile
    can_delete = False


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("-date_joined",)
    list_display = ("email", "full_name", "user_type", "phone_1", "balance", "is_email_verified", "is_active")
    list_filter = ("user_type", "is_email_verified", "is_active", "is_staff")
    search_fields = ("email", "first_name", "last_name", "phone_1", "legal_entity__inn", "individual__jshshir")
    # Balans faqat tranzaksiyalar orqali o'zgaradi (billing), shuning uchun read-only
    readonly_fields = ("balance", "last_login", "date_joined")
    inlines = [IndividualInline, LegalInline]
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Shaxsiy", {"fields": ("user_type", "first_name", "last_name", "surname", "gender", "avatar")}),
        ("Aloqa", {"fields": ("phone_1", "phone_2", "country", "city_region", "district",
                              "address_1", "address_2", "zip_code")}),
        ("Moliya", {"fields": ("currency", "balance")}),
        ("Ruxsatlar", {"fields": ("is_active", "is_email_verified", "is_staff", "is_superuser",
                                  "groups", "user_permissions")}),
        ("Sanalar", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "first_name", "last_name", "phone_1",
                                                              "password1", "password2")}),)
