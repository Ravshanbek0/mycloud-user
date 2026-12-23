from rest_framework import serializers

from apps.orders.models import OrderService

from .models import Announcement, ContactRequest, Department, KnowledgeArticle, KnowledgeCategory, Ticket, TicketMessage


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ("id", "name")


class TicketMessageSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = TicketMessage
        fields = ("id", "body", "is_staff_reply", "author_name", "created_at")
        read_only_fields = ("id", "is_staff_reply", "author_name", "created_at")

    def get_author_name(self, obj):
        return "MyCloud support" if obj.is_staff_reply else obj.author.first_name


class TicketSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)

    class Meta:
        model = Ticket
        fields = ("id", "subject", "department", "department_name", "order_service", "status", "priority",
                  "last_reply_at", "created_at")
        read_only_fields = ("id", "status", "last_reply_at", "created_at")


class TicketCreateSerializer(TicketSerializer):
    message = serializers.CharField(write_only=True, max_length=10000)

    class Meta(TicketSerializer.Meta):
        fields = TicketSerializer.Meta.fields + ("message",)

    def validate_department(self, value):
        if not value.is_active:
            raise serializers.ValidationError("Bo'lim faol emas.")
        return value

    def validate_order_service(self, value):
        if value and value.user_id != self.context["request"].user.id:
            raise serializers.ValidationError("Xizmat topilmadi.")
        return value

    def create(self, validated):
        body = validated.pop("message")
        user = self.context["request"].user
        ticket = Ticket.objects.create(user=user, **validated)
        TicketMessage.objects.create(ticket=ticket, author=user, body=body)
        return ticket


class TicketDetailSerializer(TicketSerializer):
    messages = TicketMessageSerializer(many=True, read_only=True)

    class Meta(TicketSerializer.Meta):
        fields = TicketSerializer.Meta.fields + ("messages",)


class AnnouncementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Announcement
        fields = ("id", "title", "body", "published_at")


class KnowledgeArticleSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = KnowledgeArticle
        fields = ("id", "category", "category_name", "title", "body", "updated_at")


class KnowledgeCategorySerializer(serializers.ModelSerializer):
    articles_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = KnowledgeCategory
        fields = ("id", "name", "articles_count")


class ContactRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactRequest
        fields = ("name", "last_name", "email", "phone", "department", "subject", "message")
        extra_kwargs = {"message": {"min_length": 10}}

    def validate_phone(self, value):
        digits = "".join(ch for ch in value if ch.isdigit())
        if value and not 9 <= len(digits) <= 15:
            raise serializers.ValidationError("Telefon raqami noto'g'ri.")
        return value
