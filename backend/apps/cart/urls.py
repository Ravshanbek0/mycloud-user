from apps.core.urls_helpers import opt_slash

from . import views

cart_urlpatterns = [
    opt_slash("auth-user-cart", views.CartView.as_view(), name="cart"),
    opt_slash("auth-user-cart/create", views.CartCreateView.as_view(), name="cart-create"),
    opt_slash("auth-user-cart/clear", views.CartClearView.as_view(), name="cart-clear"),
]

cart_item_urlpatterns = [
    opt_slash("auth-user-cart-items/list", views.CartItemListView.as_view(), name="cart-items"),
    opt_slash("auth-user-cart-item/create", views.CartItemCreateView.as_view(), name="cart-item-create"),
    opt_slash("auth-user-cart-item/<int:pk>/update", views.CartItemUpdateView.as_view(), name="cart-item-update"),
    opt_slash("auth-user-cart-item/<int:pk>/delete", views.CartItemDeleteView.as_view(), name="cart-item-delete"),
]
