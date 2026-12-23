from django.db import models


class Country(models.Model):
    name = models.CharField(max_length=128)
    code = models.CharField(max_length=2, unique=True, help_text="ISO 3166-1 alpha-2")
    phone_code = models.CharField(max_length=8, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "countries"

    def __str__(self):
        return self.name


class Region(models.Model):
    """Viloyat / shahar (frontendda `city_region`)."""

    country = models.ForeignKey(Country, on_delete=models.CASCADE, related_name="regions")
    name = models.CharField(max_length=128)

    class Meta:
        ordering = ["name"]
        unique_together = [("country", "name")]

    def __str__(self):
        return self.name


class District(models.Model):
    region = models.ForeignKey(Region, on_delete=models.CASCADE, related_name="districts")
    name = models.CharField(max_length=128)

    class Meta:
        ordering = ["name"]
        unique_together = [("region", "name")]

    def __str__(self):
        return self.name
