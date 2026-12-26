"""
MyCloud backend settings.

Barcha maxfiy/muhitga bog'liq qiymatlar environment o'zgaruvchilaridan olinadi
(.env.example ga qarang). Hech qachon haqiqiy kalitlarni repozitoriyga qo'shmang.
"""
import os
import sys
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlparse

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Minimal .env o'quvchi (qo'shimcha kutubxonasiz). Mavjud env qiymatlarini bosib o'tmaydi."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BASE_DIR / ".env")


def env(key, default=None, cast=str):
    value = os.environ.get(key)
    if value is None:
        return default
    if cast is bool:
        return value.lower() in {"1", "true", "yes", "on"}
    if cast is list:
        return [v.strip() for v in value.split(",") if v.strip()]
    return cast(value)


DEBUG = env("DJANGO_DEBUG", False, bool)
SECRET_KEY = env("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-only-insecure-secret-key-change-me"
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY production rejimida majburiy.")

ALLOWED_HOSTS = env("DJANGO_ALLOWED_HOSTS", ["localhost", "127.0.0.1"], list)
# Render o'zi beradi (masalan mycloud-api.onrender.com) — qo'lda yozish shart emas
RENDER_EXTERNAL_HOSTNAME = env("RENDER_EXTERNAL_HOSTNAME")
if RENDER_EXTERNAL_HOSTNAME:
    ALLOWED_HOSTS.append(RENDER_EXTERNAL_HOSTNAME)

INSTALLED_APPS = [
    # modeltranslation admin'dan oldin turishi shart
    "modeltranslation",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # 3rd party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    # local
    "apps.core",
    "apps.accounts",
    "apps.geo",
    "apps.catalog",
    "apps.cart",
    "apps.orders",
    "apps.billing",
    "apps.support",
    "apps.notifications",
]

MIDDLEWARE = [
    # /health/ ga ALLOWED_HOSTS va HTTPS-redirect'dan oldin javob beradi (apps/core/health.py)
    "apps.core.health.HealthCheckMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Database ---------------------------------------------------------------
def database_from_url(url: str) -> dict:
    """
    `postgresql://user:pass@host:5432/db?sslmode=require` (Neon, Render, Supabase) yoki
    `sqlite:///path/db.sqlite3` ni Django sozlamasiga aylantiradi. Query parametrlari OPTIONS ga o'tadi.
    """
    parsed = urlparse(url)
    if parsed.scheme == "sqlite":
        return {"ENGINE": "django.db.backends.sqlite3", "NAME": unquote(parsed.path[1:]) or BASE_DIR / "db.sqlite3"}
    if parsed.scheme not in ("postgres", "postgresql"):
        raise ImproperlyConfigured(f"DATABASE_URL: qo'llab-quvvatlanmaydigan sxema '{parsed.scheme}'")
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(parsed.path.lstrip("/")),
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname or "",
        "PORT": str(parsed.port or 5432),
        "OPTIONS": dict(parse_qsl(parsed.query)),
        # Neon bo'sh turganda ulanishlarni yopadi: eskirgan ulanish so'rovdan oldin tekshiriladi
        "CONN_MAX_AGE": env("DB_CONN_MAX_AGE", 60, int),
        "CONN_HEALTH_CHECKS": True,
    }


# Ustuvorlik: DATABASE_URL -> DB_ENGINE=postgres (alohida o'zgaruvchilar) -> SQLite
if env("DATABASE_URL"):
    DATABASES = {"default": database_from_url(env("DATABASE_URL"))}
elif env("DB_ENGINE", "sqlite") == "postgres":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("DB_NAME", "mycloud"),
            "USER": env("DB_USER", "mycloud"),
            "PASSWORD": env("DB_PASSWORD", ""),
            "HOST": env("DB_HOST", "localhost"),
            "PORT": env("DB_PORT", "5432"),
            "CONN_MAX_AGE": 60,
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

AUTH_USER_MODEL = "accounts.User"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --- i18n -------------------------------------------------------------------
# Frontend: uz -> prefiksiz, ru -> /ru/..., en -> /en/...
LANGUAGE_CODE = "uz"
LANGUAGES = [("uz", "O'zbekcha"), ("ru", "Русский"), ("en", "English")]
MODELTRANSLATION_DEFAULT_LANGUAGE = "uz"
MODELTRANSLATION_FALLBACK_LANGUAGES = ("uz", "ru", "en")
TIME_ZONE = "Asia/Tashkent"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

# Frontend ba'zi URL'larni oxirgi "/" siz chaqiradi (masalan .../clear, .../list).
# Ular core.urls.opt_slash yordamida ikkala variantda ham ro'yxatdan o'tkaziladi.
APPEND_SLASH = False

# --- DRF --------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.DefaultPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {
        "anon": env("THROTTLE_ANON", "120/min"),
        "user": env("THROTTLE_USER", "600/min"),
        "auth": env("THROTTLE_AUTH", "10/min"),
        "email": env("THROTTLE_EMAIL", "5/hour"),
        "contact": env("THROTTLE_CONTACT", "10/hour"),
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env("JWT_ACCESS_MINUTES", 15, int)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env("JWT_REFRESH_DAYS", 7, int)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

SPECTACULAR_SETTINGS = {
    "TITLE": "MyCloud API",
    "DESCRIPTION": "MyCloud mijoz kabineti uchun REST API (hosting, VPS, colocation).",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

# --- CORS -------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env(
    "CORS_ALLOWED_ORIGINS", ["http://localhost:3000", "http://127.0.0.1:3000"], list
)
CSRF_TRUSTED_ORIGINS = env("CSRF_TRUSTED_ORIGINS", [], list)
if RENDER_EXTERNAL_HOSTNAME:  # Django admin'ga HTTPS orqali kirish uchun
    CSRF_TRUSTED_ORIGINS.append(f"https://{RENDER_EXTERNAL_HOSTNAME}")

# --- Email ------------------------------------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", "")
EMAIL_PORT = env("EMAIL_PORT", 587, int)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env("EMAIL_USE_TLS", True, bool)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "MyCloud <no-reply@mycloud.uz>")

# Fon vazifalari (email): thread | sync — apps/core/tasks.py
BACKGROUND_TASKS = env("BACKGROUND_TASKS", "thread")
BACKGROUND_TASK_WORKERS = env("BACKGROUND_TASK_WORKERS", 2, int)
if len(sys.argv) > 1 and sys.argv[1] == "test":
    BACKGROUND_TASKS = "sync"  # testlar mail.outbox'ni darhol tekshira olishi uchun

# Email'dagi havolalar shu frontend manziliga yo'naltiriladi
FRONTEND_URL = env("FRONTEND_URL", "http://localhost:3000").rstrip("/")

# Portfolio demo akkaunti: landingda ochiq ko'rsatiladi, shuning uchun parolini o'zgartirish/tiklash yopiq.
# Yaratish/qayta tiklash: python manage.py seed_demo_user
DEMO_USER_EMAIL = env("DEMO_USER_EMAIL", "demo@mycloud.uz").strip().lower()
DEMO_USER_PASSWORD = env("DEMO_USER_PASSWORD", "")
# Click/Payme o'rniga demo to'lov sahifasi (portfolio/demo). Haqiqiy pul harakati yo'q.
PAYMENT_DEMO_MODE = env("PAYMENT_DEMO_MODE", False, bool)

# Kunlik vazifa (process_service_lifecycle) ni /health/ so'rovi orqali kuniga bir marta ishga tushirish.
# Bepul hostingda (Render free) cron yo'q: uptime-monitor /health/ ni har 5-10 daqiqada chaqiradi,
# kunning birinchi so'rovi vazifani fon oqimida boshlaydi. Lokal va testlarda o'chiq.
DAILY_JOBS_VIA_HEALTH = env("DAILY_JOBS_VIA_HEALTH", False, bool)

# --- Business settings ------------------------------------------------------
# True bo'lsa: email tasdiqlanmagan foydalanuvchi buyurtma bera olmaydi
REQUIRE_VERIFIED_EMAIL_FOR_ORDERS = env("REQUIRE_VERIFIED_EMAIL_FOR_ORDERS", False, bool)
INVOICE_DUE_DAYS = env("INVOICE_DUE_DAYS", 7, int)
DEFAULT_CURRENCY = "UZS"

# --- Security (production) --------------------------------------------------
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = env("SECURE_SSL_REDIRECT", True, bool)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = env("SECURE_HSTS_SECONDS", 31536000, int)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simple": {"format": "[{asctime}] {levelname} {name}: {message}", "style": "{"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "simple"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", "INFO")},
    "loggers": {"django.db.backends": {"level": "WARNING"}},
}
