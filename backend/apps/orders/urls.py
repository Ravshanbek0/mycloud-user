from apps.core.urls_helpers import opt_slash

from . import views

orders_urlpatterns = [
    opt_slash("checkout", views.CheckoutView.as_view(), name="checkout"),
    opt_slash("coupons/validate", views.CouponValidateView.as_view(), name="coupon-validate"),
    opt_slash("auth-user-order/create", views.OrderCreateView.as_view(), name="order-create"),
    opt_slash("auth-user-orders/list", views.OrderListView.as_view(), name="order-list"),
    opt_slash("auth-user-order/with-order-services/<int:pk>", views.OrderWithServicesView.as_view(),
              name="order-with-services"),
    opt_slash("auth-user-order/<int:pk>/cancel", views.OrderCancelView.as_view(), name="order-cancel"),
]

order_services_urlpatterns = [
    opt_slash("auth-user-order-service/create", views.OrderServiceCreateView.as_view(), name="order-service-create"),
    opt_slash("auth-user-order-service/list", views.OrderServiceListView.as_view(), name="order-service-list"),
    opt_slash("auth-user-order-service/<int:pk>", views.OrderServiceDetailView.as_view(), name="order-service-detail"),
    opt_slash("auth-user-order-service/<int:pk>/cancel", views.OrderServiceCancelView.as_view(),
              name="order-service-cancel"),
    opt_slash("auth-user-order-service/<int:pk>/renew", views.OrderServiceRenewView.as_view(),
              name="order-service-renew"),
    opt_slash("auth-user-order-service/<int:pk>/auto-renew", views.OrderServiceAutoRenewView.as_view(),
              name="order-service-auto-renew"),
]
