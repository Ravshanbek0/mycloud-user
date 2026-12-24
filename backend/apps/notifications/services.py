from .models import Notification

Kind, Level = Notification.Kind, Notification.Level


def _plain(value):
    # JSONField uchun Decimal/date kabi qiymatlarni satrga aylantiramiz
    return value if isinstance(value, (str, int, float, bool)) or value is None else str(value)


def notify(user, kind, *, level=Level.INFO, link="", dedupe_key="", **params) -> Notification | None:
    """Bildirishnoma yaratadi. `dedupe_key` berilsa va u allaqachon bo'lsa — qayta yaratmaydi."""
    user_id = getattr(user, "pk", user)
    if dedupe_key and Notification.objects.filter(user_id=user_id, dedupe_key=dedupe_key).exists():
        return None
    return Notification.objects.create(
        user_id=user_id, kind=kind, level=level, link=link, dedupe_key=dedupe_key,
        params={k: _plain(v) for k, v in params.items()},
    )
