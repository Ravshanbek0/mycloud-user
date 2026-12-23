from apps.core.urls_helpers import opt_slash

from . import views

urlpatterns = [
    opt_slash("countries", views.CountryListView.as_view(), name="geo-countries"),
    opt_slash("countries/<int:country_id>/regions", views.RegionListView.as_view(), name="geo-regions"),
    opt_slash("regions/<int:pk>", views.RegionDetailView.as_view(), name="geo-region-detail"),
    opt_slash("city_with_districts/<int:pk>", views.LegacyCityWithDistrictsView.as_view(), name="geo-legacy-city"),
]
