from django.db import models

from core.models import TimeStampedModel


class Company(TimeStampedModel):
    """The business that owns this ERP installation (one per deployment)."""

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    legal_name = models.CharField(max_length=255, blank=True)
    pan_number = models.CharField("PAN / VAT number", max_length=50, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    website = models.URLField(blank=True)
    address = models.TextField(blank=True)
    logo = models.ImageField(upload_to="companies/logos/", blank=True, null=True)
    currency = models.CharField(max_length=10, default="NPR")
    default_tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=13)
    invoice_terms = models.TextField(
        blank=True, default="Goods once sold will not be taken back. Payment due within 30 days."
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "companies"

    def __str__(self):
        return self.name

    @classmethod
    def current(cls):
        company = cls.objects.filter(is_active=True).order_by("id").first()
        if company is None:
            company = cls.objects.create(name="My Retail Company", code="MAIN")
        return company


class Branch(TimeStampedModel):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="branches")
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50)
    photo = models.ImageField(upload_to="branches/photos/", blank=True, null=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "branches"
        constraints = [
            models.UniqueConstraint(fields=["company", "code"], name="unique_branch_code_per_company")
        ]

    def __str__(self):
        return self.name
