from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "kind", "level", "is_read")
    list_filter = ("kind", "level", "is_read")
    search_fields = ("user__email",)
    readonly_fields = ("created_at", "updated_at")
