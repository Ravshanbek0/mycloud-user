from apps.core.urls_helpers import opt_slash

from . import views

urlpatterns = [
    opt_slash("", views.NotificationListView.as_view(), name="notification-list"),
    opt_slash("unread-count", views.UnreadCountView.as_view(), name="notification-unread-count"),
    opt_slash("<int:pk>/read", views.MarkReadView.as_view(), name="notification-read"),
    opt_slash("read-all", views.MarkAllReadView.as_view(), name="notification-read-all"),
]
