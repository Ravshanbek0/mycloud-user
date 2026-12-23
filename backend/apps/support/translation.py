from modeltranslation.translator import TranslationOptions, register

from .models import Announcement, Department, KnowledgeArticle, KnowledgeCategory


@register(Department)
class DepartmentTR(TranslationOptions):
    fields = ("name",)


@register(Announcement)
class AnnouncementTR(TranslationOptions):
    fields = ("title", "body")


@register(KnowledgeCategory)
class KnowledgeCategoryTR(TranslationOptions):
    fields = ("name",)


@register(KnowledgeArticle)
class KnowledgeArticleTR(TranslationOptions):
    fields = ("title", "body")
