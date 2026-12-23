"""
Demo to'lov shlyuzi (`PAYMENT_DEMO_MODE=true`).

Portfolio/demo uchun: Click/Payme sahifasi o'rniga frontenddagi `/demo-pay` sahifasi ochiladi.
Foydalanuvchi to'lovni "tasdiqlaydi" yoki "bekor qiladi" — natija haqiqiy provayder callback'i
chaqiradigan servis funksiyalari (`mark_invoice_paid_externally`, `confirm_pending_deposit`)
orqali qayd etiladi. Haqiqiy pul harakati yo'q; tranzaksiyalar `external_id="demo-..."` bilan
belgilanadi.

Sessiya — imzolangan token (`django.core.signing`): soxtalashtirib bo'lmaydi, 30 daqiqada eskiradi
va faqat uni yaratgan foydalanuvchiga tegishli.
"""
import uuid

from django.core import signing
from django.db import transaction
from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.exceptions import Conflict

from . import services
from .models import Invoice, Transaction
from .providers import DEMO_SALT, demo_mode

SESSION_MAX_AGE = 30 * 60
PROVIDER_NAMES = {"click": "Click", "payme": "Payme"}


class DemoConfirmSerializer(serializers.Serializer):
    session = serializers.CharField()
    outcome = serializers.ChoiceField(choices=("success", "cancel"))


def _load_session(request, token):
    if not demo_mode():
        raise Http404
    try:
        data = signing.loads(token or "", salt=DEMO_SALT, max_age=SESSION_MAX_AGE)
    except signing.SignatureExpired:
        raise ValidationError({"session": "To'lov sessiyasi muddati tugagan. Qaytadan urinib ko'ring."})
    except signing.BadSignature:
        raise ValidationError({"session": "To'lov sessiyasi yaroqsiz."})
    if data.get("u") != request.user.pk:
        raise Http404  # begona sessiya mavjudligini ham oshkor qilmaymiz
    return data


def _target(data, *, lock=False):
    """Sessiya tegishli bo'lgan hisob-faktura yoki pending depozit."""
    if data["k"] == "invoice_id":
        qs = Invoice.objects.filter(pk=data["id"], user_id=data["u"])
    elif data["k"] == "topup_id":
        qs = Transaction.objects.filter(pk=data["id"], user_id=data["u"], kind=Transaction.Kind.DEPOSIT)
    else:
        raise Http404
    if lock:
        qs = qs.select_for_update()
    obj = qs.first()
    if obj is None:
        raise Http404
    return obj


def _describe(data, obj):
    if isinstance(obj, Invoice):
        payable = obj.status == Invoice.Status.UNPAID
        return {"kind": "invoice", "amount": str(obj.total), "reference": obj.number,
                "description": f"{obj.number} hisob-faktura bo'yicha to'lov", "payable": payable,
                "status": obj.status}
    payable = obj.status == Transaction.Status.PENDING
    return {"kind": "topup", "amount": str(obj.amount), "reference": f"TOPUP-{obj.pk:06d}",
            "description": "Balansni to'ldirish", "payable": payable, "status": obj.status}


class DemoCheckoutView(APIView):
    """GET /billing/demo/checkout/?session=... — demo to'lov sahifasi uchun ma'lumot."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        data = _load_session(request, request.query_params.get("session"))
        obj = _target(data)
        return Response({
            "demo": True,
            "provider": data["p"],
            "provider_name": PROVIDER_NAMES.get(data["p"], data["p"]),
            "currency": request.user.currency,
            "return_path": data["r"],
            **_describe(data, obj),
        })


class DemoCheckoutConfirmView(APIView):
    """POST /billing/demo/checkout/confirm/ {session, outcome: success|cancel}"""

    @extend_schema(request=DemoConfirmSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = DemoConfirmSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = _load_session(request, s.validated_data["session"])
        outcome = s.validated_data["outcome"]
        external_id = f"demo-{uuid.uuid4().hex[:16]}"

        with transaction.atomic():
            obj = _target(data, lock=True)
            if not _describe(data, obj)["payable"]:
                raise Conflict("Bu to'lov allaqachon yakunlangan.")
            if outcome == "cancel":
                if isinstance(obj, Transaction):
                    obj.status = Transaction.Status.FAILED
                    obj.save(update_fields=["status", "updated_at"])
                result = "cancelled"
            elif isinstance(obj, Invoice):
                services.mark_invoice_paid_externally(obj, provider=data["p"], external_id=external_id)
                result = "paid"
            else:
                services.confirm_pending_deposit(obj, external_id=external_id)
                result = "paid"

        return Response({"status": result, "return_path": data["r"]})
