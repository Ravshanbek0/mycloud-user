"""
Yagona xato formati.

Frontend turli joylarda `detail`, `message` va `errors[].message` ni o'qiydi,
shuning uchun javob uchala kalitni ham o'z ichiga oladi:

    {
      "detail": "Birinchi xato matni",
      "message": "Birinchi xato matni",
      "errors": [{"field": "email", "message": "..."}],
      "fields": {"email": ["..."]}      # DRF'ning asl validatsiya xatolari
    }
"""
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def _flatten(data, prefix=""):
    errors = []
    if isinstance(data, dict):
        for key, value in data.items():
            field = f"{prefix}.{key}" if prefix else str(key)
            errors.extend(_flatten(value, field))
    elif isinstance(data, list):
        for item in data:
            if isinstance(item, (dict, list)):
                errors.extend(_flatten(item, prefix))
            else:
                errors.append({"field": prefix or None, "message": str(item)})
    else:
        errors.append({"field": prefix or None, "message": str(data)})
    return errors


def api_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(
            exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        )
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    if isinstance(data, dict) and set(data.keys()) <= {"detail", "code", "messages"}:
        detail = str(data.get("detail", ""))
        errors = [{"field": None, "message": detail}]
        fields = None
    else:
        errors = _flatten(data)
        fields = data
        first = errors[0] if errors else {"field": None, "message": "Xato"}
        detail = (
            f"{first['field']}: {first['message']}"
            if first.get("field") and first["field"] != "non_field_errors"
            else first["message"]
        )

    body = {"detail": detail, "message": detail, "errors": errors}
    if fields is not None:
        body["fields"] = fields
    if isinstance(data, dict) and "code" in data:
        body["code"] = data["code"]
    response.data = body
    return response


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "So'rov joriy holat bilan ziddiyatda."
    default_code = "conflict"


class PaymentRequired(exceptions.APIException):
    status_code = status.HTTP_402_PAYMENT_REQUIRED
    default_detail = "Balansda mablag' yetarli emas."
    default_code = "insufficient_funds"


def ok(data=None, status_code=status.HTTP_200_OK):
    return Response(data if data is not None else {"detail": "OK"}, status=status_code)
