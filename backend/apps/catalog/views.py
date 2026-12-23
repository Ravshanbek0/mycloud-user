from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.permissions import AllowAny

from .models import ColocationAddon, OperatingSystem, Plan, Service, Tariff
from .serializers import (
    ColocationAddonSerializer,
    OperatingSystemSerializer,
    ServiceWithTariffsSerializer,
    TariffWithPlansSerializer,
)


class PublicMixin:
    """Katalog ochiq: mehmonlar ham ko'ra oladi, eskirgan token 401 bermaydi."""

    permission_classes = [AllowAny]
    authentication_classes = []


def _plans_prefetch():
    return Prefetch("plans", queryset=Plan.objects.filter(is_active=True).select_related("tariff"))


class ServicesWithTariffsView(PublicMixin, generics.ListAPIView):
    serializer_class = ServiceWithTariffsSerializer

    def get_queryset(self):
        tariffs = Tariff.objects.filter(is_active=True).prefetch_related(_plans_prefetch())
        return Service.objects.filter(is_active=True).prefetch_related(Prefetch("tariffs", queryset=tariffs))


class TariffWithPlansByNameView(PublicMixin, generics.RetrieveAPIView):
    serializer_class = TariffWithPlansSerializer

    def get_object(self):
        qs = Tariff.objects.filter(is_active=True).select_related("service").prefetch_related(_plans_prefetch())
        return get_object_or_404(qs, name__iexact=self.kwargs["name"])


class TariffDetailView(PublicMixin, generics.RetrieveAPIView):
    serializer_class = TariffWithPlansSerializer

    def get_queryset(self):
        return Tariff.objects.filter(is_active=True).select_related("service").prefetch_related(_plans_prefetch())


class OperatingSystemListView(PublicMixin, generics.ListAPIView):
    serializer_class = OperatingSystemSerializer
    queryset = OperatingSystem.objects.filter(is_active=True)


class ActiveColocationAddonListView(PublicMixin, generics.ListAPIView):
    serializer_class = ColocationAddonSerializer
    queryset = ColocationAddon.objects.filter(is_active=True)
