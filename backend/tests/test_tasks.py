import threading

from django.core import mail
from django.test import TestCase, override_settings

from apps.accounts.emails import _deliver
from apps.core import tasks


class BackgroundTaskTests(TestCase):
    @override_settings(BACKGROUND_TASKS="thread")
    def test_thread_mode_runs_after_commit_in_another_thread(self):
        done, seen = threading.Event(), {}

        def job(value):
            seen["thread"], seen["value"] = threading.current_thread().name, value
            done.set()

        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            tasks.run_in_background(job, 42)
        self.assertFalse(done.is_set())  # tranzaksiya yakunlanmaguncha ishga tushmaydi
        for callback in callbacks:
            callback()
        self.assertTrue(done.wait(5))
        self.assertEqual(seen["value"], 42)
        self.assertTrue(seen["thread"].startswith("bg-task"))

    @override_settings(BACKGROUND_TASKS="sync")
    def test_failing_task_is_logged_not_raised(self):
        def boom():
            raise RuntimeError("smtp down")

        with self.assertLogs("apps.core.tasks", level="ERROR"):
            with self.captureOnCommitCallbacks(execute=True):
                tasks.run_in_background(boom)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_deliver_sends_prepared_email(self):
        _deliver("verify_email", "Mavzu", "Matn", "a@test.uz")
        self.assertEqual(mail.outbox[0].to, ["a@test.uz"])
