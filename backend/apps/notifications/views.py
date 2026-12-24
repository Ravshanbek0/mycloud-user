from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .serializers import NotificationSerializer


def own(user):
    if not user.is_authenticated:  # swagger sxema generatsiyasi
        return Notification.objects.none()
    return Notification.objects.filter(user=user)


class NotificationListView(generics.ListAPIView):
    """GET /notifications/ — oxirgi bildirishnomalar (?is_read=false — faqat o'qilmaganlar)."""

    serializer_class = NotificationSerializer
    filterset_fields = ("is_read", "kind")

    def get_queryset(self):
        return own(self.request.user)


class UnreadCountView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response({"unread": own(request.user).filter(is_read=False).count()})


class MarkReadView(APIView):
    @extend_schema(request=None, responses=NotificationSerializer)
    def post(self, request, pk):
        item = get_object_or_404(own(request.user), pk=pk)
        if not item.is_read:
            item.is_read = True
            item.save(update_fields=["is_read", "updated_at"])
        return Response(NotificationSerializer(item).data)


class MarkAllReadView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        updated = own(request.user).filter(is_read=False).update(is_read=True)
        return Response({"updated": updated, "unread": 0})
