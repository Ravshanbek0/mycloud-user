"""
Fon vazifalari (BE-05).

`run_in_background(fn, *args)` — vazifani joriy DB tranzaksiyasi muvaffaqiyatli yakunlangach
(`transaction.on_commit`) ishga tushiradi:

- `BACKGROUND_TASKS=thread` (standart): kichik `ThreadPoolExecutor` da — HTTP javob SMTP'ni
  kutmaydi. Vazifalar faqat tayyor ma'lumot bilan ishlaydi (bazaga murojaat qilmaydi).
- `BACKGROUND_TASKS=sync`: shu oqimda (testlar va debug uchun).

Katta yuklama yoki qayta urinish kerak bo'lsa, shu interfeys ortida Celery/RQ ga o'tish kifoya —
chaqiruvchi kod o'zgarmaydi.
"""
import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import transaction

logger = logging.getLogger(__name__)

_executor = None


def _get_executor() -> ThreadPoolExecutor:
    global _executor
    if _executor is None:
        _executor = ThreadPoolExecutor(
            max_workers=getattr(settings, "BACKGROUND_TASK_WORKERS", 2), thread_name_prefix="bg-task"
        )
    return _executor


def _safe_call(fn, args, kwargs):
    try:
        fn(*args, **kwargs)
    except Exception:  # fon vazifasi xatosi jim yo'qolmasin
        logger.exception("Fon vazifasi xato bilan tugadi: %s", getattr(fn, "__name__", fn))


def run_in_background(fn, *args, **kwargs) -> None:
    def submit():
        if getattr(settings, "BACKGROUND_TASKS", "thread") == "sync":
            _safe_call(fn, args, kwargs)
        else:
            _get_executor().submit(_safe_call, fn, args, kwargs)

    transaction.on_commit(submit)
