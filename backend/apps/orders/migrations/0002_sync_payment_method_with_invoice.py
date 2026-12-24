"""Ilgari to'langan buyurtmalarda `payment_method`ni invoys haqiqatda to'langan usulga moslaydi."""
from django.db import migrations

PAID_VIA_TO_METHOD = {"balance": "balance", "click": "click", "payme": "payme", "bank": "bank_transaction"}


def forwards(apps, schema_editor):
    Invoice = apps.get_model("billing", "Invoice")
    Order = apps.get_model("orders", "Order")
    for invoice in Invoice.objects.filter(status="paid").exclude(paid_via="").only("order_id", "paid_via"):
        method = PAID_VIA_TO_METHOD.get(invoice.paid_via)
        if method:
            Order.objects.filter(pk=invoice.order_id).exclude(payment_method=method).update(payment_method=method)


class Migration(migrations.Migration):
    dependencies = [("orders", "0001_initial"), ("billing", "0001_initial")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
