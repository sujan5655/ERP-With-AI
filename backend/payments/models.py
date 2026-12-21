from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class PaymentMethod(models.TextChoices):
    CASH = "CASH", "Cash"
    BANK_TRANSFER = "BANK_TRANSFER", "Bank transfer"
    CARD = "CARD", "Card"
    CHEQUE = "CHEQUE", "Cheque"
    ESEWA = "ESEWA", "eSewa"
    KHALTI = "KHALTI", "Khalti"
    FONEPAY = "FONEPAY", "Fonepay QR"
    OTHER = "OTHER", "Other"


class PaymentStatus(models.TextChoices):
    COMPLETED = "COMPLETED", "Completed"
    VOID = "VOID", "Void"


class BasePayment(TimeStampedModel):
    payment_number = models.CharField(max_length=50, unique=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.COMPLETED)
    payment_date = models.DateField()
    reference = models.CharField(max_length=200, blank=True, help_text="Cheque no., transaction ID, etc.")
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    void_reason = models.CharField(max_length=255, blank=True)

    class Meta:
        abstract = True
        ordering = ["-payment_date", "-id"]

    def __str__(self):
        return self.payment_number


class Payment(BasePayment):
    """Money received from a customer against an invoice."""

    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.PROTECT, related_name="payments")

    class Meta(BasePayment.Meta):
        pass


class SupplierPayment(BasePayment):
    """Money paid to a supplier against a purchase order / bill."""

    purchase_order = models.ForeignKey("purchasing.PurchaseOrder", on_delete=models.PROTECT, related_name="supplier_payments")

    class Meta(BasePayment.Meta):
        pass
