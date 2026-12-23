from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.permissions import AllowAny

from .models import Country, Region
from .serializers import CountrySerializer, RegionSerializer, RegionWithDistrictsSerializer


class CountryListView(generics.ListAPIView):
    """GET /common/geolocation/countries — ro'yxatdan o'tish formasi uchun ochiq."""

    permission_classes = [AllowAny]
    authentication_classes = []  # eskirgan token yuborilsa ham 401 bermasligi uchun
    serializer_class = CountrySerializer
    queryset = Country.objects.all()
    search_fields = ("name",)


class RegionListView(generics.ListAPIView):
    """GET /common/geolocation/countries/<id>/regions — to'g'ri kaskad (tavsiya etiladi)."""

    permission_classes = [AllowAny]
    authentication_classes = []  # eskirgan token yuborilsa ham 401 bermasligi uchun
    serializer_class = RegionSerializer
    pagination_class = None

    def get_queryset(self):
        return Region.objects.filter(country_id=self.kwargs["country_id"])


class RegionDetailView(generics.RetrieveAPIView):
    """GET /common/geolocation/regions/<id> — viloyat + tumanlari."""

    permission_classes = [AllowAny]
    authentication_classes = []  # eskirgan token yuborilsa ham 401 bermasligi uchun
    serializer_class = RegionWithDistrictsSerializer
    queryset = Region.objects.prefetch_related("districts")


class LegacyCityWithDistrictsView(generics.RetrieveAPIView):
    """
    GET /common/geolocation/city_with_districts/<id>  (ESKI, frontend moslik uchun)

    Joriy frontend bu yerga *davlat* id'sini yuboradi va bitta "shahar" kutadi.
    Moslik uchun: id bo'yicha Region topilsa — o'shani, aks holda shu davlatning
    birinchi viloyatini tumanlari bilan qaytaramiz. Frontend `regions` endpointiga
    o'tishi kerak (docs/AUDIT.md, FE-07).
    """

    permission_classes = [AllowAny]
    authentication_classes = []  # eskirgan token yuborilsa ham 401 bermasligi uchun
    serializer_class = RegionWithDistrictsSerializer

    def get_object(self):
        pk = self.kwargs["pk"]
        qs = Region.objects.prefetch_related("districts")
        region = qs.filter(country_id=pk).first()
        return region or get_object_or_404(qs, pk=pk)
