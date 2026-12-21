from decimal import Decimal

from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class PurchaseOrder(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        CONFIRMED = "CONFIRMED", "Ordered"
        PARTIALLY_RECEIVED = "PARTIALLY_RECEIVED", "Partially received"
        RECEIVED = "RECEIVED", "Received"
        CANCELLED = "CANCELLED", "Cancelled"

    BILLABLE = (Status.CONFIRMED, Status.PARTIALLY_RECEIVED, Status.RECEIVED)

    order_number = models.CharField(max_length=50, unique=True)
    supplier = models.ForeignKey("suppliers.Supplier", on_delete=models.PROTECT, related_name="purchase_orders")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="purchase_orders")
    order_date = models.DateField()
    expected_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    supplier_reference = models.CharField(max_length=100, blank=True, help_text="Supplier invoice / bill number")
    notes = models.TextField(blank=True)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-order_date", "-id"]

    def __str__(self):
        return self.order_number

    @property
    def balance_due(self):
        return self.grand_total - self.amount_paid

    @property
    def payment_status(self):
        if self.status not in self.BILLABLE:
            return "NOT_BILLED"
        if self.amount_paid <= 0:
            return "UNPAID"
        if self.amount_paid < self.grand_total:
            return "PARTIAL"
        return "PAID"

    def recalculate_totals(self, save=True):
        subtotal = tax = Decimal("0")
        for item in self.items.all():
            subtotal += item.subtotal
            tax += item.tax_amount
        self.subtotal = subtotal.quantize(Decimal("0.01"))
        self.tax_total = tax.quantize(Decimal("0.01"))
        self.grand_total = self.subtotal + self.tax_total
        if save:
            self.save(update_fields=["subtotal", "tax_total", "grand_total", "updated_at"])


class PurchaseOrderItem(models.Model):
    purchase_order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="purchase_order_items")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    received_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.purchase_order.order_number} - {self.product.name}"

    @property
    def subtotal(self):
        return self.quantity * self.unit_cost

    @property
    def tax_amount(self):
        return (self.subtotal * self.tax_rate / 100).quantize(Decimal("0.01"))

    @property
    def total(self):
        return self.subtotal + self.tax_amount

    @property
    def remaining_quantity(self):
        return self.quantity - self.received_quantity
