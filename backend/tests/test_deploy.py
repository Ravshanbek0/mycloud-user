"""Joylashtirish sozlamalari: DATABASE_URL va /health/ orqali kunlik vazifa."""
from datetime import timedelta
from unittest import mock

from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from apps.core.models import DailyJobRun
from apps.core import scheduler
from apps.core.scheduler import run_daily_if_due
from config.settings import database_from_url

from .base import BaseAPITest


class DatabaseUrlTests(SimpleTestCase):
    def test_neon_style_url(self):
        db = database_from_url("postgresql://neondb_owner:p%40ss@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require")
        self.assertEqual(db["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual((db["USER"], db["PASSWORD"], db["NAME"]), ("neondb_owner", "p@ss", "neondb"))
        self.assertEqual((db["HOST"], db["PORT"]), ("ep-x.eu-central-1.aws.neon.tech", "5432"))
        self.assertEqual(db["OPTIONS"], {"sslmode": "require"})
        self.assertTrue(db["CONN_HEALTH_CHECKS"])

    def test_sqlite_and_unknown_scheme(self):
        self.assertEqual(database_from_url("sqlite:///tmp/x.sqlite3")["NAME"], "tmp/x.sqlite3")
        from django.core.exceptions import ImproperlyConfigured

        with self.assertRaises(ImproperlyConfigured):
            database_from_url("mysql://u:p@h/db")


@override_settings(DEMO_USER_PASSWORD="")
class DailyJobTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        scheduler._checked_on = None

    def test_runs_once_per_day(self):
        with mock.patch("apps.core.scheduler.call_command") as cmd:
            self.assertEqual(run_daily_if_due(background=False), ["process_service_lifecycle"])
            self.assertEqual(run_daily_if_due(background=False), [])
        cmd.assert_called_once()
        job = DailyJobRun.objects.get()
        self.assertEqual((job.last_run_on, job.last_status), (timezone.localdate(), "ok"))

    def test_later_pings_do_not_touch_database(self):
        with mock.patch("apps.core.scheduler.call_command"):
            run_daily_if_due(background=False)
        with self.assertNumQueries(0):
            self.assertEqual(run_daily_if_due(background=False), [])

    def test_failure_is_retried_on_next_ping(self):
        with mock.patch("apps.core.scheduler.call_command", side_effect=RuntimeError("db down")):
            run_daily_if_due(background=False)
        job = DailyJobRun.objects.get()
        self.assertEqual(job.last_status, "failed")
        self.assertEqual(job.last_run_on, timezone.localdate() - timedelta(days=1))
        with mock.patch("apps.core.scheduler.call_command") as cmd:
            self.assertEqual(run_daily_if_due(background=False), ["process_service_lifecycle"])
        cmd.assert_called_once()

    def test_health_triggers_only_when_enabled(self):
        with mock.patch("apps.core.scheduler.run_daily_if_due", return_value=["x"]) as run:
            self.assertNotIn("daily_jobs_started", self.client.get("/health/").json())
            run.assert_not_called()
            with override_settings(DAILY_JOBS_VIA_HEALTH=True):
                self.assertEqual(self.client.get("/health/").json()["daily_jobs_started"], ["x"])
            run.assert_called_once()

    @override_settings(DEBUG=False, SECURE_SSL_REDIRECT=True, ALLOWED_HOSTS=["mycloud-api.onrender.com"])
    def test_health_answers_internal_host_over_http(self):
        # Render health-check'i: Host=localhost:10000, HTTP — 400/301 emas, 200 bo'lishi kerak
        self.assertEqual(self.client.get("/health/", HTTP_HOST="localhost:10000").status_code, 200)
        self.assertEqual(self.client.get("/users/user-profile/", HTTP_HOST="localhost:10000").status_code, 400)

    def test_real_command_runs(self):
        run_daily_if_due(background=False)
        self.assertEqual(DailyJobRun.objects.get().last_status, "ok")

    @override_settings(DEMO_USER_PASSWORD="Demo-Pass-For-Tests-1")
    def test_demo_reset_runs_first_when_demo_configured(self):
        from django.core.management import call_command

        call_command("seed_demo", verbosity=0)
        self.assertEqual(run_daily_if_due(background=False), ["seed_demo_user", "process_service_lifecycle"])
        self.assertEqual(set(DailyJobRun.objects.values_list("last_status", flat=True)), {"ok"})
