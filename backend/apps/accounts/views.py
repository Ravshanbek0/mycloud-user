from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.core.exceptions import ok

from .demo import forbid_demo, is_demo_user
from .emails import send_password_reset_email, send_verification_email
from .models import User
from .serializers import (
    BalanceSerializer,
    ChangePasswordSerializer,
    EmailSerializer,
    LogoutSerializer,
    ProfileSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    VerifyEmailSerializer,
)
from .tokens import decode_uid, email_verification_token, password_reset_token

GENERIC_EMAIL_REPLY = {"detail": "Agar bu email ro'yxatdan o'tgan bo'lsa, unga xat yuborildi."}


class AuthThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class EmailThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "email"


class LoginView(AuthThrottleMixin, TokenObtainPairView):
    """POST /auth/token/ {email, password} -> {access, refresh}"""


class RefreshView(TokenRefreshView):
    """POST /auth/token-refresh/ {refresh} -> {access, refresh} (refresh rotatsiya qilinadi)"""


class LogoutView(APIView):
    """
    POST /auth/logout/ {refresh} — refresh tokenni qora ro'yxatga kiritadi.

    Access token talab qilinmaydi: u allaqachon eskirgan bo'lishi mumkin, chiqish esa
    baribir ishlashi kerak. Refresh tokenga egalik yetarli dalil.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=LogoutSerializer, responses={205: None})
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            RefreshToken(serializer.validated_data["refresh"]).blacklist()
        except TokenError:
            pass  # Allaqachon yaroqsiz — natija bir xil
        return Response(status=status.HTTP_205_RESET_CONTENT)


class RegisterView(AuthThrottleMixin, generics.CreateAPIView):
    """POST /users/register/"""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = RegisterSerializer

    def perform_create(self, serializer):
        user = serializer.save()
        send_verification_email(user)  # yuborish tranzaksiya yakunlangach, fonda

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(ProfileSerializer(serializer.instance, context={"request": request}).data,
                        status=status.HTTP_201_CREATED)


class VerifyEmailView(APIView):
    """POST /users/verify-email {uid, token}"""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=VerifyEmailSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = VerifyEmailSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = decode_uid(s.validated_data["uid"])
        if user and user.is_email_verified:
            return ok({"detail": "Email allaqachon tasdiqlangan."})
        if not user or not email_verification_token.check_token(user, s.validated_data["token"]):
            return Response({"detail": "Tasdiqlash havolasi yaroqsiz yoki muddati o'tgan."}, status=400)
        user.is_email_verified = True
        user.save(update_fields=["is_email_verified"])
        return ok({"detail": "Email muvaffaqiyatli tasdiqlandi."})


class ResendVerificationView(EmailThrottleMixin, APIView):
    """POST /users/resend-verification {email} — email mavjudligini oshkor qilmaydi."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=EmailSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = EmailSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=s.validated_data["email"], is_active=True).first()
        if user and not user.is_email_verified:
            send_verification_email(user)
        return ok(GENERIC_EMAIL_REPLY)


class SendResetPasswordEmailView(EmailThrottleMixin, APIView):
    """POST /auth/send-reset-password-email/ {email}"""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=EmailSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        s = EmailSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=s.validated_data["email"], is_active=True).first()
        if user and not is_demo_user(user):  # demo akkaunt paroli tiklanmaydi
            send_password_reset_email(user)
        return ok(GENERIC_EMAIL_REPLY)


class ResetPasswordView(AuthThrottleMixin, APIView):
    """
    POST /auth/reset-password/?uid=..&token=..  {new_password}
    (uid/token body ichida ham yuborilishi mumkin)
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=ResetPasswordSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        payload = {
            "uid": request.data.get("uid") or request.query_params.get("uid"),
            "token": request.data.get("token") or request.query_params.get("token"),
            "new_password": request.data.get("new_password"),
        }
        s = ResetPasswordSerializer(data=payload)
        s.is_valid(raise_exception=True)
        user = decode_uid(s.validated_data["uid"])
        if not user or is_demo_user(user) or not password_reset_token.check_token(user, s.validated_data["token"]):
            return Response({"detail": "Havola yaroqsiz yoki muddati o'tgan.",
                             "message": "Havola yaroqsiz yoki muddati o'tgan."}, status=400)
        from django.contrib.auth import password_validation

        password_validation.validate_password(s.validated_data["new_password"], user)
        user.set_password(s.validated_data["new_password"])
        # Parolni tiklash havolasi orqali kirish email egaligini ham isbotlaydi
        user.is_email_verified = True
        user.save(update_fields=["password", "is_email_verified"])
        return ok({"detail": "Parol muvaffaqiyatli yangilandi.", "message": "Parol muvaffaqiyatli yangilandi."})


class ChangePasswordView(AuthThrottleMixin, APIView):
    """POST /auth/change-password/ {current_password, new_password, repeat_password}"""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=ChangePasswordSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        forbid_demo(request.user)
        s = ChangePasswordSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        request.user.set_password(s.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return ok({"detail": "Parol o'zgartirildi. Qayta tizimga kiring."})


class ProfileView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /users/user-profile/"""

    serializer_class = ProfileSerializer
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_object(self):
        return (
            User.objects.select_related("country", "city_region", "district", "individual", "legal_entity")
            .get(pk=self.request.user.pk)
        )


class BalanceView(APIView):
    """GET /users/user-balance/ -> {balance, currency}"""

    @extend_schema(responses=BalanceSerializer)
    def get(self, request):
        user = User.objects.only("balance", "currency").get(pk=request.user.pk)  # har doim bazadagi qiymat
        return ok(BalanceSerializer({"balance": user.balance, "currency": user.currency}).data)
