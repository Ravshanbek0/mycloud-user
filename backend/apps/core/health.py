"""
`/health/` — uptime-monitor va hosting health-check'i uchun.

Middleware sifatida eng birinchi turadi, ya'ni ALLOWED_HOSTS va HTTPS-redirect tekshiruvidan OLDIN
javob beradi: Render health-check'i ichkaridan `Host: localhost:10000` bilan, HTTP orqali keladi
va oddiy view'da 400 (DisallowedHost) yoki 301 olib, deploy "muvaffaqiyatsiz" deb hisoblanardi.
Javobda hech qanday maxfiy ma'lumot yo'q.
"""
import logging

from django.conf import settings
from django.http import JsonResponse

logger = logging.getLogger(__name__)

HEALTH_PATH = "/health/"


def health_response():
    data = {"status": "ok"}
    if settings.DAILY_JOBS_VIA_HEALTH:
        from .scheduler import run_daily_if_due

        try:
            data["daily_jobs_started"] = run_daily_if_due()
        except Exception:  # noqa: BLE001 — health javobi baza muammosi tufayli yiqilmasin
            logger.exception("Kunlik vazifani boshlab bo'lmadi")
    return JsonResponse(data)


class HealthCheckMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == HEALTH_PATH and request.method in ("GET", "HEAD"):
            return health_response()
        return self.get_response(request)
