from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel


class Department(models.Model):
    name = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class Ticket(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Ochiq"
        PENDING = "pending", "Mijoz javobi kutilmoqda"
        ANSWERED = "answered", "Javob berilgan"
        CLOSED = "closed", "Yopilgan"

    class Priority(models.TextChoices):
        LOW = "low", "Past"
        MEDIUM = "medium", "O'rta"
        HIGH = "high", "Yuqori"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tickets")
    department = models.ForeignKey(Department, on_delete=models.PROTECT)
    order_service = models.ForeignKey("orders.OrderService", on_delete=models.SET_NULL, null=True, blank=True)
    subject = models.CharField(max_length=200)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN, db_index=True)
    priority = models.CharField(max_length=8, choices=Priority.choices, default=Priority.MEDIUM)
    last_reply_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-last_reply_at"]

    def __str__(self):
        return f"#{self.pk} {self.subject}"


class TicketMessage(TimeStampedModel):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    body = models.TextField(max_length=10000)
    is_staff_reply = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at"]


class Announcement(TimeStampedModel):
    title = models.CharField(max_length=200)
    body = models.TextField()
    is_published = models.BooleanField(default=True)
    published_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-published_at"]

    def __str__(self):
        return self.title


class KnowledgeCategory(models.Model):
    name = models.CharField(max_length=100)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        verbose_name_plural = "knowledge categories"

    def __str__(self):
        return self.name


class KnowledgeArticle(TimeStampedModel):
    category = models.ForeignKey(KnowledgeCategory, on_delete=models.CASCADE, related_name="articles")
    title = models.CharField(max_length=200)
    body = models.TextField()
    is_published = models.BooleanField(default=True)

    class Meta:
        ordering = ["category", "title"]

    def __str__(self):
        return self.title


class ContactRequest(TimeStampedModel):
    """Landing sahifadagi "Biz bilan bog'laning" formasi orqali kelgan murojaat (akkauntsiz)."""

    class Desk(models.TextChoices):
        INFO = "info", "Umumiy savollar"
        SUPPORT = "support", "Texnik yordam"
        SALES = "sales", "Sotuv"
        FINANCE = "finance", "Moliya"
        MANAGEMENT = "management", "Rahbariyat"
        HR = "hr", "Ish o'rinlari"
        IDEAS = "ideas", "Takliflar"

    name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80, blank=True)
    email = models.EmailField()
    phone = models.CharField(max_length=32, blank=True)
    department = models.CharField(max_length=16, choices=Desk.choices, default=Desk.INFO)
    subject = models.CharField(max_length=200, blank=True)
    message = models.TextField(max_length=5000)
    is_processed = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} <{self.email}> — {self.subject or self.get_department_display()}"
