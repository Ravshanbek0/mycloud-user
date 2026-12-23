from apps.core.urls_helpers import opt_slash

from . import demo, views

urlpatterns = [
    opt_slash("invoices", views.InvoiceListView.as_view(), name="invoice-list"),
    opt_slash("invoices/<int:pk>", views.InvoiceDetailView.as_view(), name="invoice-detail"),
    opt_slash("invoices/<int:pk>/pay", views.InvoicePayView.as_view(), name="invoice-pay"),
    opt_slash("transactions", views.TransactionListView.as_view(), name="transaction-list"),
    opt_slash("top-up", views.TopUpView.as_view(), name="top-up"),
    opt_slash("summary", views.BillingSummaryView.as_view(), name="billing-summary"),
    opt_slash("demo/checkout", demo.DemoCheckoutView.as_view(), name="demo-checkout"),
    opt_slash("demo/checkout/confirm", demo.DemoCheckoutConfirmView.as_view(), name="demo-checkout-confirm"),
]
