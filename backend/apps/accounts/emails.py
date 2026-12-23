import logging

from django.conf import settings
from django.core.mail import send_mail
from django.template.loader import render_to_string

from apps.core.tasks import run_in_background

from .tokens import email_verification_token, encode_uid, password_reset_token

logger = logging.getLogger(__name__)


def _deliver(template: str, subject: str, body: str, to: str) -> None:
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)
    except Exception:  # SMTP xatosi foydalanuvchi so'rovini yiqitmasligi kerak
        logger.exception("Email yuborilmadi: %s -> %s", template, to)


def _send(template: str, subject: str, to: str, context: dict) -> None:
    # Matn (token, havola) so'rov ichida tayyorlanadi; fonga faqat SMTP orqali yuborish o'tadi.
    # Bu javob vaqtini ham tekislaydi: parol tiklashda email mavjudligi vaqtdan bilinmaydi.
    body = render_to_string(f"emails/{template}.txt", context)
    run_in_background(_deliver, template, subject, body, to)


def send_verification_email(user) -> None:
    uid, token = encode_uid(user), email_verification_token.make_token(user)
    link = f"{settings.FRONTEND_URL}/auth/confirm-email?uid={uid}&token={token}&email={user.email}"
    _send("verify_email", "[MyCloud] Email manzilingizni tasdiqlang", user.email, {"user": user, "link": link})


def send_password_reset_email(user) -> None:
    uid, token = encode_uid(user), password_reset_token.make_token(user)
    link = f"{settings.FRONTEND_URL}/auth/reset-password?uid={uid}&token={token}"
    _send("reset_password", "[MyCloud] Parolni tiklash", user.email, {"user": user, "link": link})
