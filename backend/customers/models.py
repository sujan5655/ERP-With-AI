from django.db import models

from core.models import TimeStampedModel


class Customer(TimeStampedModel):
    class CustomerType(models.TextChoices):
        RETAIL = "RETAIL", "Retail"
        WHOLESALE = "WHOLESALE", "Wholesale"
        CORPORATE = "CORPORATE", "Corporate"

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    customer_type = models.CharField(max_length=20, choices=CustomerType.choices, default=CustomerType.RETAIL)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    address = models.TextField(blank=True)
    tax_number = models.CharField("PAN / VAT number", max_length=100, blank=True)
    credit_limit = models.DecimalField(max_digits=14, decimal_places=2, default=0,
                                       help_text="0 means cash only / no credit check")
    payment_terms_days = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
