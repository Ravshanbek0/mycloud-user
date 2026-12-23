"""
To'lov tizimlari (Click / Payme) uchun checkout havolasi.

Bu modul faqat *redirect* havolasini yasaydi. To'lovni tasdiqlash uchun provayderning
server->server callback'lari (Payme Merchant API JSON-RPC: CheckPerformTransaction,
CreateTransaction, PerformTransaction, CancelTransaction...; Click: Prepare/Complete)
alohida implementatsiya va provayder bilan shartnoma/test talab qiladi — docs/AUDIT.md BE-01.

DEMO rejim (`PAYMENT_DEMO_MODE=true`): haqiqiy provayder o'rniga frontenddagi `/demo-pay`
sahifasiga imzolangan sessiya bilan yo'naltiriladi (`apps/billing/demo.py`). Tasdiqlash
haqiqiy callback ishlatadigan servis funksiyalari orqali o'tadi — portfolio/demo uchun.
"""
import base64
from decimal import Decimal
from urllib.parse import urlencode

from django.conf import settings
from django.core import signing
from rest_framework.exceptions import APIException

DEMO_SALT = "billing.demo-checkout"


class ProviderNotConfigured(APIException):
    status_code = 503
    default_detail = "To'lov tizimi hali sozlanmagan. Iltimos, balans yoki bank o'tkazmasidan foydalaning."
    default_code = "provider_not_configured"


def _cfg(name):
    return getattr(settings, name, "") or __import__("os").environ.get(name, "")


def demo_mode() -> bool:
    return bool(getattr(settings, "PAYMENT_DEMO_MODE", False))


def demo_checkout_url(provider: str, *, account_key: str, account_id, user_id, return_path: str) -> str:
    token = signing.dumps(
        {"p": provider, "k": account_key, "id": account_id, "u": user_id, "r": return_path}, salt=DEMO_SALT
    )
    return f"{settings.FRONTEND_URL}/demo-pay?{urlencode({'session': token})}"


def provider_checkout_url(provider: str, amount, *, account_key: str, account_id, return_path: str,
                          user_id=None) -> str:
    """
    Click/Payme to'lov sahifasiga havola.

    `account_key` — provayder callback'ida to'lov nimaga tegishli ekanini aniqlash uchun
    (`invoice_id` yoki `topup_id`). Callback'lar hali yo'q — docs/AUDIT.md BE-01.
    """
    if provider not in ("payme", "click"):
        raise ProviderNotConfigured(f"Noma'lum to'lov tizimi: {provider}")
    if demo_mode():
        return demo_checkout_url(provider, account_key=account_key, account_id=account_id, user_id=user_id,
                                 return_path=return_path)
    return_url = f"{settings.FRONTEND_URL}{return_path}"
    amount = Decimal(amount)
    if provider == "payme":
        merchant = _cfg("PAYME_MERCHANT_ID")
        if not merchant:
            raise ProviderNotConfigured()
        tiyin = int(amount * 100)
        params = f"m={merchant};ac.{account_key}={account_id};a={tiyin};c={return_url}"
        return "https://checkout.paycom.uz/" + base64.b64encode(params.encode()).decode()
    if provider == "click":
        service_id, merchant_id = _cfg("CLICK_SERVICE_ID"), _cfg("CLICK_MERCHANT_ID")
        if not (service_id and merchant_id):
            raise ProviderNotConfigured()
        query = urlencode({"service_id": service_id, "merchant_id": merchant_id, "amount": f"{amount:.2f}",
                           "transaction_param": f"{account_key}:{account_id}", "return_url": return_url})
        return f"https://my.click.uz/services/pay?{query}"
    raise ProviderNotConfigured(f"Noma'lum to'lov tizimi: {provider}")


def ensure_provider_configured(provider: str) -> None:
    """Yozuv yaratishdan OLDIN tekshirish: sozlanmagan provayder uchun yetim pending tranzaksiya qolmasin."""
    if provider in ("payme", "click") and demo_mode():
        return
    if provider == "payme" and not _cfg("PAYME_MERCHANT_ID"):
        raise ProviderNotConfigured()
    if provider == "click" and not (_cfg("CLICK_SERVICE_ID") and _cfg("CLICK_MERCHANT_ID")):
        raise ProviderNotConfigured()
    if provider not in ("payme", "click"):
        raise ProviderNotConfigured(f"Noma'lum to'lov tizimi: {provider}")


def checkout_url(invoice, provider: str) -> str:
    return provider_checkout_url(provider, invoice.total, account_key="invoice_id", account_id=invoice.pk,
                                 return_path="/admin/invoices", user_id=invoice.user_id)
