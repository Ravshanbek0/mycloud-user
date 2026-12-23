from django.contrib import admin, messages

from apps.core.exceptions import Conflict

from . import services
from .models import Invoice, Transaction


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ("number", "user", "status", "total", "invoice_date", "due_date", "paid_via")
    list_filter = ("status", "paid_via")
    search_fields = ("number", "user__email")
    readonly_fields = ("number", "user", "order", "subtotal", "discount", "total", "paid_at", "paid_via")
    actions = ["mark_paid_bank"]

    @admin.action(description="Bank o'tkazmasi orqali to'langan deb belgilash")
    def mark_paid_bank(self, request, queryset):
        done = 0
        for invoice in queryset.filter(status=Invoice.Status.UNPAID):
            try:
                services.mark_invoice_paid_externally(invoice, provider="bank")
                done += 1
            except Conflict as exc:
                self.message_user(request, f"{invoice}: {exc.detail}", messages.WARNING)
        self.message_user(request, f"{done} ta hisob-faktura to'langan deb belgilandi.", messages.SUCCESS)


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    """Tranzaksiyalar o'zgartirilmaydi (audit izi); faqat kutilayotgan to'ldirish tasdiqlanadi. Qo'lda: `manage.py topup_balance`."""

    list_display = ("id", "user", "direction", "kind", "status", "amount", "balance_after", "provider", "created_at")
    list_filter = ("direction", "kind", "provider", "status")
    search_fields = ("user__email", "external_id", "description")
    actions = ["confirm_deposits"]

    @admin.action(description="Kutilayotgan balans to'ldirishni tasdiqlash (pul kelgani tekshirilgach)")
    def confirm_deposits(self, request, queryset):
        done = skipped = 0
        for tx in queryset:
            try:
                services.confirm_pending_deposit(tx)
                done += 1
            except Conflict:
                skipped += 1
        self.message_user(request, f"Tasdiqlandi: {done}, o'tkazib yuborildi: {skipped}.")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
