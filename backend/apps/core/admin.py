from django.contrib import admin

from .models import DailyJobRun


@admin.register(DailyJobRun)
class DailyJobRunAdmin(admin.ModelAdmin):
    list_display = ("name", "last_run_on", "last_status", "updated_at")
    readonly_fields = ("name", "last_run_on", "last_status", "last_output", "updated_at")
