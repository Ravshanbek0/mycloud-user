import re

from django.core import mail

from apps.accounts.models import User

from .base import TEST_PASSWORD, BaseAPITest


class RegistrationTests(BaseAPITest):
    def test_register_individual_like_frontend_then_login(self):
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.post("/users/register/", self.frontend_register_payload(), format="json")
        self.assertEqual(r.status_code, 201, r.data)
        user = User.objects.get(email="new@test.uz")
        self.assertEqual(user.individual.passport_number, "0123456")  # parseFloat nolni yo'qotgan edi
        self.assertEqual(user.individual.passport_seria, "AA")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/auth/confirm-email?uid=", mail.outbox[0].body)

        r = self.client.post("/auth/token/", {"email": "new@test.uz", "password": TEST_PASSWORD}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.data)
        self.assertIn("refresh", r.data)

    def test_register_legal_entity_ignores_empty_individual_data(self):
        payload = self.frontend_register_payload(
            user_type="L",
            individual_data={"birthdate": "", "JShShIR": None, "passport_seria": "", "passport_number": None},
            legal_entity_data={"company_name": "MyCo MChJ", "bank_name": "Kapitalbank",
                               "account_number": "20208000900123456001", "INN": "123456789",
                               "MFO": "01088", "OKED": "62010"},
        )
        r = self.client.post("/users/register/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(User.objects.get(email="new@test.uz").legal_entity.inn, "123456789")

    def test_register_validation_errors_have_frontend_shape(self):
        r = self.client.post("/users/register/", self.frontend_register_payload(individual_data=None,
                                                                                phone_1="901234567"), format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("detail", r.data)
        self.assertTrue(all("message" in e for e in r.data["errors"]))

    def test_register_rejects_district_from_other_region(self):
        from apps.geo.models import District

        other = District.objects.exclude(region=self.region).first()
        r = self.client.post("/users/register/", self.frontend_register_payload(district=other.id), format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("district", r.data["fields"])

    def test_register_duplicate_email_and_weak_password(self):
        self.make_user(email="new@test.uz")
        r = self.client.post("/users/register/", self.frontend_register_payload(), format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/users/register/", self.frontend_register_payload(email="x@test.uz", password="12345678"),
                             format="json")
        self.assertEqual(r.status_code, 400)

    def test_public_endpoints_ignore_stale_token(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer expired.invalid.token")
        self.assertEqual(self.client.get("/common/geolocation/countries").status_code, 200)
        r = self.client.post("/users/register/", self.frontend_register_payload(), format="json")
        self.assertEqual(r.status_code, 201, r.data)


class EmailAndPasswordFlowTests(BaseAPITest):
    def _link_params(self, body):
        return dict(re.findall(r"[?&](uid|token)=([^&\s]+)", body))

    def test_verify_email(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/users/register/", self.frontend_register_payload(), format="json")
        params = self._link_params(mail.outbox[0].body)
        r = self.client.post("/users/verify-email", params, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(User.objects.get(email="new@test.uz").is_email_verified)
        bad = self.client.post("/users/verify-email", {"uid": params["uid"], "token": "bad-token"}, format="json")
        self.assertEqual(bad.status_code, 200)  # allaqachon tasdiqlangan

    def test_reset_password_does_not_leak_and_works(self):
        user = self.make_user()
        r = self.client.post("/auth/send-reset-password-email/", {"email": "nobody@test.uz"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/auth/send-reset-password-email/", {"email": user.email}, format="json")
        params = self._link_params(mail.outbox[0].body)
        r = self.client.post(f"/auth/reset-password/?uid={params['uid']}&token={params['token']}",
                             {"new_password": "N3w-Secure-Pass"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        r = self.client.post("/auth/token/", {"email": user.email, "password": "N3w-Secure-Pass"}, format="json")
        self.assertEqual(r.status_code, 200)
        # Token bir martalik
        r = self.client.post(f"/auth/reset-password/?uid={params['uid']}&token={params['token']}",
                             {"new_password": "Another-Pass-9"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("message", r.data)

    def test_change_password_and_logout(self):
        user = self.make_user()
        tokens = self.client.post("/auth/token/", {"email": user.email, "password": TEST_PASSWORD}, format="json").data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        r = self.client.post("/auth/change-password/", {"current_password": "wrong", "new_password": "N3w-Secure-Pass",
                                                        "repeat_password": "N3w-Secure-Pass"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/auth/logout/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 205)
        r = self.client.post("/auth/token-refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_logout_works_with_expired_access_token(self):
        """Frontend access token eskirgan paytda ham chiqa olishi kerak."""
        user = self.make_user()
        tokens = self.client.post("/auth/token/", {"email": user.email, "password": TEST_PASSWORD}, format="json").data
        self.client.credentials(HTTP_AUTHORIZATION="Bearer expired.or.invalid")
        r = self.client.post("/auth/logout/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 205)
        self.client.credentials()
        r = self.client.post("/auth/token-refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_wrong_credentials(self):
        self.make_user()
        r = self.client.post("/auth/token/", {"email": "user@test.uz", "password": "nope"}, format="json")
        self.assertEqual(r.status_code, 401)


class ProfileTests(BaseAPITest):
    def test_profile_get_patch_with_dotted_keys(self):
        self.login(self.make_user())
        r = self.client.get("/users/user-profile/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["individual"]["JShShIR"], "12345678901234")

        r = self.client.patch("/users/user-profile/", {"first_name": "Vali", "individual.given_by": "Yangi IIB",
                                                       "email": "hacker@test.uz"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["first_name"], "Vali")
        self.assertEqual(r.data["individual"]["given_by"], "Yangi IIB")
        self.assertEqual(r.data["email"], "user@test.uz")  # email o'zgarmaydi

    def test_balance_and_language_prefix(self):
        self.login(self.make_user(balance=5000))
        self.assertEqual(self.client.get("/users/user-balance/").data["balance"], "5000.00")
        ru = self.client.get("/ru/user-side-services/services-with-tariff-names/?limit=10&offset=0")
        self.assertEqual(ru.status_code, 200)
        self.assertIn("Хостинг", [s["name"] for s in ru.data["results"]])

    def test_protected_endpoints_require_auth(self):
        for url in ["/users/user-profile/", "/orders/auth-user-orders/list/", "/billing/invoices/"]:
            self.assertEqual(self.client.get(url).status_code, 401, url)
