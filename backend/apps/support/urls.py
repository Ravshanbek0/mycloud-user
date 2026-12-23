from apps.core.urls_helpers import opt_slash

from . import views

urlpatterns = [
    opt_slash("contact", views.ContactRequestCreateView.as_view(), name="contact-request"),
    opt_slash("departments", views.DepartmentListView.as_view(), name="support-departments"),
    opt_slash("tickets", views.TicketListCreateView.as_view(), name="ticket-list"),
    opt_slash("tickets/<int:pk>", views.TicketDetailView.as_view(), name="ticket-detail"),
    opt_slash("tickets/<int:pk>/messages", views.TicketReplyView.as_view(), name="ticket-reply"),
    opt_slash("tickets/<int:pk>/close", views.TicketCloseView.as_view(), name="ticket-close"),
    opt_slash("announcements", views.AnnouncementListView.as_view(), name="announcements"),
    opt_slash("knowledge/categories", views.KnowledgeCategoryListView.as_view(), name="knowledge-categories"),
    opt_slash("knowledge/articles", views.KnowledgeArticleListView.as_view(), name="knowledge-articles"),
    opt_slash("knowledge/articles/<int:pk>", views.KnowledgeArticleDetailView.as_view(), name="knowledge-article"),
]
