"""
URL xaritasi frontend kutgan yo'llarga mos.

`i18n_patterns(prefix_default_language=False)`:
    /users/user-profile/      -> o'zbekcha (standart)
    /ru/users/user-profile/   -> ruscha
    /en/users/user-profile/   -> inglizcha
"""
from django.conf import settings
from django.conf.urls.i18n import i18n_patterns
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.accounts.urls import auth_urlpatterns, users_urlpatterns
from apps.billing.views import DashboardSummaryView
from apps.cart.urls import cart_item_urlpatterns, cart_urlpatterns
from apps.core.urls_helpers import opt_slash
from apps.orders.urls import order_services_urlpatterns, orders_urlpatterns


def health(_request):
    return JsonResponse({"status": "ok"})


api_patterns = [
    path("auth/", include((auth_urlpatterns, "auth"))),
    path("users/", include((users_urlpatterns, "users"))),
    path("common/geolocation/", include(("apps.geo.urls", "geo"))),
    path("user-side-services/", include(("apps.catalog.urls", "catalog"))),
    path("shopping-cart/", include((cart_urlpatterns, "cart"))),
    path("shopping-cart-item/", include((cart_item_urlpatterns, "cart_item"))),
    path("orders/", include((orders_urlpatterns, "orders"))),
    path("order-services/", include((order_services_urlpatterns, "order_services"))),
    path("billing/", include(("apps.billing.urls", "billing"))),
    path("support/", include(("apps.support.urls", "support"))),
    path("notifications/", include(("apps.notifications.urls", "notifications"))),
    opt_slash("dashboard/summary", DashboardSummaryView.as_view(), name="dashboard-summary"),
]

urlpatterns = [
    path("health/", health),
    path("admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),
] + i18n_patterns(*api_patterns, prefix_default_language=False)

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
