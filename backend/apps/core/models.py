from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class DailyJobRun(models.Model):
    """Kunlik vazifa oxirgi marta qaysi kuni ishga tushgani (apps.core.scheduler)."""

    name = models.CharField(max_length=64, unique=True)
    last_run_on = models.DateField()
    last_status = models.CharField(max_length=16, blank=True)
    last_output = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.last_run_on}, {self.last_status or '—'})"
