from decimal import Decimal

from django.conf import settings
from django.db import models

from core.models import TimeStampedModel

CENT = Decimal("0.01")


class SalesOrder(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft / Quotation"
        CONFIRMED = "CONFIRMED", "Invoiced"
        CANCELLED = "CANCELLED", "Cancelled"

    order_number = models.CharField(max_length=50, unique=True)
    invoice_number = models.CharField(max_length=50, unique=True, null=True, blank=True)
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT, related_name="sales_orders")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="sales_orders")
    order_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    notes = models.TextField(blank=True)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    discount_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cost_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-order_date", "-id"]

    def __str__(self):
        return self.order_number

    @property
    def balance_due(self):
        return self.grand_total - self.amount_paid

    @property
    def gross_profit(self):
        return self.subtotal - self.discount_total - self.cost_total

    @property
    def payment_status(self):
        if self.status != self.Status.CONFIRMED:
            return "NOT_INVOICED"
        if self.amount_paid <= 0:
            return "UNPAID"
        if self.amount_paid < self.grand_total:
            return "PARTIAL"
        return "PAID"

    def recalculate_totals(self, save=True):
        subtotal = discount = tax = cost = Decimal("0")
        for item in self.items.all():
            subtotal += item.gross_amount
            discount += item.discount_amount
            tax += item.tax_amount
            cost += item.unit_cost * item.quantity
        self.subtotal = subtotal.quantize(CENT)
        self.discount_total = discount.quantize(CENT)
        self.tax_total = tax.quantize(CENT)
        self.cost_total = cost.quantize(CENT)
        self.grand_total = self.subtotal - self.discount_total + self.tax_total
        if save:
            self.save(update_fields=["subtotal", "discount_total", "tax_total", "grand_total", "cost_total", "updated_at"])


class SalesOrderItem(models.Model):
    sales_order = models.ForeignKey(SalesOrder, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="sales_order_items")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0,
                                    help_text="Average cost captured when the invoice was issued")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.sales_order.order_number} - {self.product.name}"

    @property
    def gross_amount(self):
        return self.quantity * self.unit_price

    @property
    def discount_amount(self):
        return (self.gross_amount * self.discount_percent / 100).quantize(CENT)

    @property
    def net_amount(self):
        return self.gross_amount - self.discount_amount

    @property
    def tax_amount(self):
        return (self.net_amount * self.tax_rate / 100).quantize(CENT)

    @property
    def total(self):
        return self.net_amount + self.tax_amount
