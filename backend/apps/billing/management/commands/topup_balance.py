from decimal import Decimal, InvalidOperation

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User
from apps.billing.models import Transaction
from apps.billing.services import credit_balance


class Command(BaseCommand):
    help = "Foydalanuvchi balansini to'ldiradi (bank o'tkazmasi / test uchun). Misol: topup_balance a@b.uz 500000"

    def add_arguments(self, parser):
        parser.add_argument("email")
        parser.add_argument("amount")
        parser.add_argument("--note", default="Balansni to'ldirish (admin)")
        parser.add_argument("--external-id", default="")

    def handle(self, email, amount, note, external_id, **options):
        try:
            amount = Decimal(amount)
        except InvalidOperation:
            raise CommandError("Summa noto'g'ri")
        user = User.objects.filter(email__iexact=email).first()
        if not user:
            raise CommandError("Foydalanuvchi topilmadi")
        tx = credit_balance(user, amount, provider="admin", description=note, external_id=external_id,
                            kind=Transaction.Kind.DEPOSIT)
        if options["verbosity"]:
            self.stdout.write(self.style.SUCCESS(f"OK: {user.email} balansi {tx.balance_after}"))
