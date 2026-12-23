from apps.core.urls_helpers import opt_slash

from . import views

auth_urlpatterns = [
    opt_slash("token", views.LoginView.as_view(), name="token-obtain"),
    opt_slash("token-refresh", views.RefreshView.as_view(), name="token-refresh"),
    opt_slash("logout", views.LogoutView.as_view(), name="logout"),
    opt_slash("send-reset-password-email", views.SendResetPasswordEmailView.as_view(), name="send-reset-email"),
    opt_slash("reset-password", views.ResetPasswordView.as_view(), name="reset-password"),
    opt_slash("change-password", views.ChangePasswordView.as_view(), name="change-password"),
]

users_urlpatterns = [
    opt_slash("register", views.RegisterView.as_view(), name="register"),
    opt_slash("verify-email", views.VerifyEmailView.as_view(), name="verify-email"),
    opt_slash("resend-verification", views.ResendVerificationView.as_view(), name="resend-verification"),
    opt_slash("user-profile", views.ProfileView.as_view(), name="user-profile"),
    opt_slash("user-balance", views.BalanceView.as_view(), name="user-balance"),
]
