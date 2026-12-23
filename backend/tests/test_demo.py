from django.core import mail
from django.core.management import call_command
from django.test import override_settings

from apps.accounts.models import User
from apps.orders.models import OrderService

from .base import TEST_PASSWORD, BaseAPITest

DEMO_EMAIL = "demo@test.uz"


@override_settings(DEMO_USER_EMAIL=DEMO_EMAIL, DEMO_USER_PASSWORD=TEST_PASSWORD)
class DemoAccountTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        call_command("seed_demo_user", verbosity=0)
        self.demo = User.objects.get(email=DEMO_EMAIL)

    def test_seed_is_idempotent_and_ready_to_explore(self):
        call_command("seed_demo_user", verbosity=0)
        self.assertEqual(User.objects.filter(email=DEMO_EMAIL).count(), 1)
        active = OrderService.objects.filter(user=self.demo, status=OrderService.Status.ACTIVE)
        self.assertEqual(active.count(), 2)
        self.demo.refresh_from_db()
        self.assertGreaterEqual(self.demo.balance, 1_500_000)

    def test_demo_can_log_in(self):
        response = self.client.post("/auth/token/", {"email": DEMO_EMAIL, "password": TEST_PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200, response.data)

    def test_demo_password_cannot_be_changed(self):
        self.login(self.demo)
        response = self.client.post(
            "/auth/change-password/",
            {"current_password": TEST_PASSWORD, "new_password": "Another-Pass-2026", "repeat_password": "Another-Pass-2026"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.demo.refresh_from_db()
        self.assertTrue(self.demo.check_password(TEST_PASSWORD))

    def test_demo_password_reset_email_is_not_sent(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post("/auth/send-reset-password-email/", {"email": DEMO_EMAIL}, format="json")
        self.assertEqual(response.status_code, 200)  # javob boshqa emaillar bilan bir xil (enumeration yo'q)
        self.assertEqual(len(mail.outbox), 0)

    def test_regular_user_reset_email_still_sent(self):
        self.make_user(email="real@test.uz")
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/auth/send-reset-password-email/", {"email": "real@test.uz"}, format="json")
        self.assertEqual(len(mail.outbox), 1)
