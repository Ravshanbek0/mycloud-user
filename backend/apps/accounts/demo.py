from django.conf import settings
from rest_framework.exceptions import PermissionDenied

DEMO_LOCKED_MESSAGE = "Bu demo akkaunt: parolni o'zgartirish o'chirilgan. O'z akkauntingizni ochib, barcha imkoniyatlarni sinab ko'ring."


def is_demo_user(user) -> bool:
    email = getattr(user, "email", "") or ""
    return bool(settings.DEMO_USER_EMAIL) and email.lower() == settings.DEMO_USER_EMAIL


def forbid_demo(user):
    """Hammaga ochiq demo akkauntni begonalar "egallab olmasligi" uchun."""
    if is_demo_user(user):
        raise PermissionDenied(DEMO_LOCKED_MESSAGE)
