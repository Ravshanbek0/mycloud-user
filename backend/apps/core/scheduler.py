"""
Bepul hosting uchun "kambag'al cron".

Render free'da cron yo'q, GitHub Actions'dagi jadval esa repoda 60 kun faollik bo'lmasa o'chib qoladi.
Shuning uchun kunlik vazifa ilovaning o'zida: uptime-monitor `/health/` ni muntazam chaqiradi va kunning
(Asia/Tashkent) birinchi so'rovi `run_daily_if_due()` orqali vazifani fon oqimida bir marta boshlaydi.

Bir necha gunicorn worker yoki parallel so'rov bo'lsa ham vazifa kuniga bir marta ishlaydi:
"bugun"ni egallash bitta shartli UPDATE bilan qilinadi (SQLite va PostgreSQL'da atomik).

Har bir jarayon bugun tekshirgan kunini xotirada saqlaydi, shuning uchun /health/ bazaga kuniga
(har worker uchun) bir marta tegadi. Bu muhim: Neon bepul tarifida baza 5 daqiqa bo'sh tursa uxlaydi
va CU-soat sarflamaydi — har 10 daqiqalik ping bazani uyg'otib tursa, oylik limit tugab qoladi.
"""
import io
import logging
import threading
from datetime import timedelta

from django.conf import settings
from django.core.management import call_command
from django.db import close_old_connections
from django.utils import timezone

from .models import DailyJobRun

logger = logging.getLogger(__name__)

def daily_commands() -> list[str]:
    """
    Tartib muhim: avval demo akkaunt asl holatiga qaytariladi (tashrif buyuruvchilar bekor qilgan
    xizmatlar, sarflangan balans), keyin lifecycle uning ko'rgazma xizmatiga uzaytirish hisobini yozadi.
    """
    commands = ["process_service_lifecycle"]
    if settings.DEMO_USER_PASSWORD:
        commands.insert(0, "seed_demo_user")
    return commands


_checked_on = None  # shu jarayon bazani oxirgi marta qaysi kuni tekshirgan
_lock = threading.Lock()


def _claim(name: str, today) -> bool:
    DailyJobRun.objects.get_or_create(name=name, defaults={"last_run_on": today - timedelta(days=1)})
    return DailyJobRun.objects.filter(name=name, last_run_on__lt=today).update(last_run_on=today) == 1


def _run(name: str, today) -> None:
    global _checked_on
    out = io.StringIO()
    try:
        call_command(name, stdout=out, stderr=out)
        status = "ok"
    except Exception:  # noqa: BLE001 — fon oqimi: xatoni log qilib, ertaga qayta urinamiz
        logger.exception("Kunlik vazifa xato bilan tugadi: %s", name)
        status = "failed"
        _checked_on = None
        # Bugungi "egallash"ni bekor qilamiz — keyingi health so'rovi qayta urinadi
        DailyJobRun.objects.filter(name=name, last_run_on=today).update(last_run_on=today - timedelta(days=1))
    DailyJobRun.objects.filter(name=name).update(last_status=status, last_output=out.getvalue()[-4000:])
    logger.info("Kunlik vazifa %s: %s %s", name, status, out.getvalue().strip())


def run_daily_if_due(background: bool = True) -> list[str]:
    """Bugun hali ishlamagan kunlik vazifalarni boshlaydi. Boshlangan vazifalar nomlarini qaytaradi."""
    global _checked_on
    today = timezone.localdate()
    with _lock:
        if _checked_on == today:
            return []  # bazaga tegmaymiz
        started = [name for name in daily_commands() if _claim(name, today)]
        _checked_on = today
    if not started:
        return []

    def work():
        try:
            for name in started:
                _run(name, today)
        finally:
            close_old_connections()  # fon oqimining DB ulanishini yopamiz

    if background:
        threading.Thread(target=work, name="daily-jobs", daemon=True).start()
    else:
        work()
    return started
