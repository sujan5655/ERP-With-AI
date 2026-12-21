from django.db import models

from companies.models import Branch
from core.models import TimeStampedModel


class Warehouse(TimeStampedModel):
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="warehouses")
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    photo = models.ImageField(upload_to="warehouses/photos/", blank=True, null=True)
    address = models.TextField(blank=True)
    manager_name = models.CharField(max_length=200, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    capacity = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True, help_text="Storage capacity in units"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
