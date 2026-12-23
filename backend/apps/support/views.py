from django.conf import settings
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.exceptions import Conflict

from .models import Announcement, ContactRequest, Department, KnowledgeArticle, KnowledgeCategory, Ticket, TicketMessage
from .serializers import (
    AnnouncementSerializer,
    ContactRequestSerializer,
    DepartmentSerializer,
    KnowledgeArticleSerializer,
    KnowledgeCategorySerializer,
    TicketCreateSerializer,
    TicketDetailSerializer,
    TicketMessageSerializer,
    TicketSerializer,
)


class PublicMixin:
    permission_classes = [AllowAny]
    authentication_classes = []


class DepartmentListView(generics.ListAPIView):
    serializer_class = DepartmentSerializer
    pagination_class = None
    queryset = Department.objects.filter(is_active=True)


class TicketListCreateView(generics.ListCreateAPIView):
    filterset_fields = ("status", "department")
    search_fields = ("subject",)

    def get_serializer_class(self):
        return TicketCreateSerializer if self.request.method == "POST" else TicketSerializer

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Ticket.objects.none()
        return Ticket.objects.filter(user=self.request.user).select_related("department")


class TicketDetailView(generics.RetrieveAPIView):
    serializer_class = TicketDetailSerializer

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Ticket.objects.none()
        return Ticket.objects.filter(user=self.request.user).prefetch_related("messages__author")


class TicketReplyView(APIView):
    @extend_schema(request=TicketMessageSerializer, responses=TicketMessageSerializer)
    def post(self, request, pk):
        ticket = get_object_or_404(Ticket.objects.filter(user=request.user), pk=pk)
        if ticket.status == Ticket.Status.CLOSED:
            raise Conflict("Yopilgan murojaatga javob yozib bo'lmaydi. Yangi murojaat oching.")
        s = TicketMessageSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        msg = TicketMessage.objects.create(ticket=ticket, author=request.user, body=s.validated_data["body"])
        ticket.status, ticket.last_reply_at = Ticket.Status.OPEN, timezone.now()
        ticket.save(update_fields=["status", "last_reply_at", "updated_at"])
        return Response(TicketMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class TicketCloseView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request, pk):
        ticket = get_object_or_404(Ticket.objects.filter(user=request.user), pk=pk)
        ticket.status = Ticket.Status.CLOSED
        ticket.save(update_fields=["status", "updated_at"])
        return Response(TicketSerializer(ticket).data)


class AnnouncementListView(PublicMixin, generics.ListAPIView):
    serializer_class = AnnouncementSerializer

    def get_queryset(self):
        return Announcement.objects.filter(is_published=True, published_at__lte=timezone.now())


class KnowledgeCategoryListView(PublicMixin, generics.ListAPIView):
    serializer_class = KnowledgeCategorySerializer
    pagination_class = None

    def get_queryset(self):
        return KnowledgeCategory.objects.annotate(
            articles_count=Count("articles", filter=Q(articles__is_published=True))
        )


class KnowledgeArticleListView(PublicMixin, generics.ListAPIView):
    """GET /support/knowledge/articles/?search=...&category=..."""

    serializer_class = KnowledgeArticleSerializer
    filterset_fields = ("category",)
    # Tarjima yo'q bo'lsa matn fallback tilda ko'rsatiladi, shuning uchun
    # qidiruv ham barcha til ustunlari bo'yicha ishlashi kerak.
    search_fields = tuple(
        f"{field}_{code}" for field in ("title", "body") for code, _ in settings.LANGUAGES
    )

    def get_queryset(self):
        return KnowledgeArticle.objects.filter(is_published=True).select_related("category")


class KnowledgeArticleDetailView(PublicMixin, generics.RetrieveAPIView):
    serializer_class = KnowledgeArticleSerializer
    queryset = KnowledgeArticle.objects.filter(is_published=True).select_related("category")


class ContactRequestCreateView(PublicMixin, generics.CreateAPIView):
    """Landingdagi aloqa formasi: akkauntsiz murojaat. Spamdan himoya — soatiga cheklangan."""

    serializer_class = ContactRequestSerializer
    queryset = ContactRequest.objects.none()
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "contact"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Xabaringiz qabul qilindi."}, status=status.HTTP_201_CREATED)
