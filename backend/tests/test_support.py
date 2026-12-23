from rest_framework.test import APITestCase


class KnowledgeSearchFallbackTests(APITestCase):
    def test_search_matches_untranslated_article_in_other_language(self):
        from apps.support.models import KnowledgeArticle, KnowledgeCategory

        category = KnowledgeCategory.objects.create(name="Boshlash")
        KnowledgeArticle.objects.create(
            category=category, title="VPS serverga SSH orqali ulanish", body="ssh root@IP", is_published=True
        )
        for prefix in ("", "/en", "/ru"):
            response = self.client.get(f"{prefix}/support/knowledge/articles/", {"search": "SSH"})
            self.assertEqual(response.status_code, 200, prefix)
            self.assertEqual(response.data["count"], 1, prefix)


class ContactRequestTests(APITestCase):
    url = "/support/contact/"

    def payload(self, **extra):
        data = {
            "name": "Ali",
            "email": "ali@example.com",
            "phone": "+998 90 123-45-67",
            "department": "sales",
            "subject": "VPS",
            "message": "Bir nechta VPS kerak, narx bo'yicha maslahat bering.",
        }
        data.update(extra)
        return data

    def test_anonymous_can_send_contact_request(self):
        from apps.support.models import ContactRequest

        response = self.client.post(self.url, self.payload(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(ContactRequest.objects.count(), 1)
        self.assertEqual(ContactRequest.objects.get().department, "sales")

    def test_validation_errors(self):
        response = self.client.post(
            self.url, self.payload(email="not-an-email", message="qisqa", phone="12"), format="json"
        )
        self.assertEqual(response.status_code, 400)
        for field in ("email", "message", "phone"):
            self.assertIn(field, response.data["fields"])
