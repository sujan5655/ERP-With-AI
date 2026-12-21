from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class Inventory(TimeStampedModel):
    """Stock on hand for one product in one warehouse, valued at weighted average cost."""

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="inventory_records")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="inventory_records")
    quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    average_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    reorder_level = models.PositiveIntegerField(default=0)
    bin_location = models.CharField(max_length=50, blank=True)

    class Meta:
        verbose_name_plural = "inventory"
        constraints = [
            models.UniqueConstraint(fields=["product", "warehouse"], name="unique_product_per_warehouse"),
            models.CheckConstraint(condition=models.Q(quantity__gte=0), name="inventory_quantity_not_negative"),
        ]

    def __str__(self):
        return f"{self.product.name} @ {self.warehouse.name}"

    @property
    def is_low(self):
        return self.quantity <= self.reorder_level


class StockMovement(models.Model):
    class MovementType(models.TextChoices):
        OPENING = "OPENING", "Opening stock"
        PURCHASE = "PURCHASE", "Purchase receipt"
        SALE = "SALE", "Sale"
        SALE_RETURN = "SALE_RETURN", "Sale return / cancellation"
        TRANSFER_IN = "TRANSFER_IN", "Transfer in"
        TRANSFER_OUT = "TRANSFER_OUT", "Transfer out"
        ADJUSTMENT_IN = "ADJUSTMENT_IN", "Adjustment (gain)"
        ADJUSTMENT_OUT = "ADJUSTMENT_OUT", "Adjustment (loss)"

    INBOUND = {"OPENING", "PURCHASE", "SALE_RETURN", "TRANSFER_IN", "ADJUSTMENT_IN"}
    OUTBOUND = {"SALE", "TRANSFER_OUT", "ADJUSTMENT_OUT"}

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="stock_movements")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="stock_movements")
    movement_type = models.CharField(max_length=30, choices=MovementType.choices, db_index=True)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    balance_after = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    reference = models.CharField(max_length=100, blank=True, db_index=True)
    note = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.get_movement_type_display()} {self.quantity} × {self.product.name}"

    @property
    def signed_quantity(self):
        return self.quantity if self.movement_type in self.INBOUND else -self.quantity


class StockTransfer(models.Model):
    transfer_number = models.CharField(max_length=50, unique=True)
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="stock_transfers")
    from_warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="outgoing_transfers")
    to_warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="incoming_transfers")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    note = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.transfer_number


class StockAdjustment(models.Model):
    class Reason(models.TextChoices):
        STOCK_COUNT = "STOCK_COUNT", "Physical stock count"
        DAMAGED = "DAMAGED", "Damaged goods"
        EXPIRED = "EXPIRED", "Expired"
        LOST = "LOST", "Lost / theft"
        FOUND = "FOUND", "Found"
        OPENING = "OPENING", "Opening balance"
        OTHER = "OTHER", "Other"

    adjustment_number = models.CharField(max_length=50, unique=True)
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="stock_adjustments")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="stock_adjustments")
    reason = models.CharField(max_length=20, choices=Reason.choices)
    previous_quantity = models.DecimalField(max_digits=12, decimal_places=2)
    counted_quantity = models.DecimalField(max_digits=12, decimal_places=2)
    difference = models.DecimalField(max_digits=12, decimal_places=2)
    value_impact = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    note = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.adjustment_number
