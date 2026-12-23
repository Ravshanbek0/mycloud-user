from apps.core.urls_helpers import opt_slash

from . import views

urlpatterns = [
    opt_slash("services-with-tariff-names", views.ServicesWithTariffsView.as_view(), name="catalog-services"),
    opt_slash("tariff-with-plans-by-tariff-name/<str:name>", views.TariffWithPlansByNameView.as_view(),
              name="catalog-tariff-by-name"),
    opt_slash("tariffs/<int:pk>", views.TariffDetailView.as_view(), name="catalog-tariff"),
    opt_slash("operating-systems", views.OperatingSystemListView.as_view(), name="catalog-os"),
    opt_slash("active-colocation-addons", views.ActiveColocationAddonListView.as_view(), name="catalog-addons"),
]
