from django.contrib import admin
from django.utils import timezone
from modeltranslation.admin import TranslationAdmin

from .models import Announcement, ContactRequest, Department, KnowledgeArticle, KnowledgeCategory, Ticket, TicketMessage


class TicketMessageInline(admin.StackedInline):
    model = TicketMessage
    extra = 1
    fields = ("author", "body", "is_staff_reply", "created_at")
    readonly_fields = ("created_at",)


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("id", "subject", "user", "department", "status", "priority", "last_reply_at")
    list_filter = ("status", "priority", "department")
    search_fields = ("subject", "user__email")
    inlines = [TicketMessageInline]

    def save_formset(self, request, form, formset, change):
        instances = formset.save(commit=False)
        for msg in instances:
            if not msg.pk:
                msg.author = request.user
                msg.is_staff_reply = True
                ticket = msg.ticket
                ticket.status, ticket.last_reply_at = Ticket.Status.ANSWERED, timezone.now()
                ticket.save(update_fields=["status", "last_reply_at", "updated_at"])
            msg.save()
        formset.save_m2m()


admin.site.register(Department, TranslationAdmin)
admin.site.register(Announcement, TranslationAdmin)
admin.site.register(KnowledgeCategory, TranslationAdmin)


@admin.register(KnowledgeArticle)
class KnowledgeArticleAdmin(TranslationAdmin):
    list_display = ("title", "category", "is_published", "updated_at")
    list_filter = ("category", "is_published")
    search_fields = ("title",)


@admin.register(ContactRequest)
class ContactRequestAdmin(admin.ModelAdmin):
    list_display = ("created_at", "name", "email", "department", "subject", "is_processed")
    list_filter = ("is_processed", "department")
    search_fields = ("name", "last_name", "email", "subject", "message")
    list_editable = ("is_processed",)
    readonly_fields = ("created_at", "updated_at")
