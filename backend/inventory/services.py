"""
All stock changes go through `apply_movement`, which locks the inventory row,
updates quantity and weighted-average cost, and writes the movement ledger.
"""

from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from core.models import DocumentSequence

from .models import Inventory, StockAdjustment, StockMovement, StockTransfer

TWO = Decimal("0.01")
M = StockMovement.MovementType


def _q(value):
    return Decimal(value).quantize(TWO, rounding=ROUND_HALF_UP)


def _lock_inventory(product, warehouse):
    inventory, _ = Inventory.objects.get_or_create(
        product=product, warehouse=warehouse,
        defaults={"reorder_level": product.reorder_level, "average_cost": product.cost_price},
    )
    return Inventory.objects.select_for_update().select_related("product", "warehouse").get(pk=inventory.pk)


@transaction.atomic
def apply_movement(*, product, warehouse, movement_type, quantity, unit_cost=None,
                   reference="", note="", user=None):
    quantity = _q(quantity)
    if quantity <= 0:
        raise ValidationError("Quantity must be greater than zero.")
    if not warehouse.is_active:
        raise ValidationError(f"Warehouse {warehouse.name} is inactive.")

    inventory = _lock_inventory(product, warehouse)

    if movement_type in StockMovement.INBOUND:
        cost = _q(unit_cost) if unit_cost is not None else (inventory.average_cost or product.cost_price)
        new_qty = inventory.quantity + quantity
        if new_qty > 0:
            inventory.average_cost = _q(
                (inventory.quantity * inventory.average_cost + quantity * cost) / new_qty
            )
        inventory.quantity = new_qty
    elif movement_type in StockMovement.OUTBOUND:
        if inventory.quantity < quantity:
            raise ValidationError(
                f"Insufficient stock for {product.name} in {warehouse.name}: "
                f"available {inventory.quantity}, requested {quantity}."
            )
        cost = inventory.average_cost
        inventory.quantity -= quantity
    else:
        raise ValidationError(f"Unknown movement type {movement_type}.")

    inventory.save(update_fields=["quantity", "average_cost", "updated_at"])

    movement = StockMovement.objects.create(
        product=product, warehouse=warehouse, movement_type=movement_type, quantity=quantity,
        unit_cost=cost, balance_after=inventory.quantity, reference=reference, note=note,
        created_by=user,
    )

    if movement_type in StockMovement.OUTBOUND and inventory.is_low:
        from notifications.services import notify_low_stock

        inventory_id = inventory.pk
        transaction.on_commit(lambda: notify_low_stock(inventory_id))

    return movement


@transaction.atomic
def transfer_stock(*, product, from_warehouse, to_warehouse, quantity, note="", user=None):
    if from_warehouse == to_warehouse:
        raise ValidationError("Source and destination warehouses must be different.")
    number = DocumentSequence.next_number("TRF")
    out = apply_movement(
        product=product, warehouse=from_warehouse, movement_type=M.TRANSFER_OUT,
        quantity=quantity, reference=number, note=note or f"Transfer to {to_warehouse.name}", user=user,
    )
    apply_movement(
        product=product, warehouse=to_warehouse, movement_type=M.TRANSFER_IN, quantity=quantity,
        unit_cost=out.unit_cost, reference=number, note=note or f"Transfer from {from_warehouse.name}", user=user,
    )
    return StockTransfer.objects.create(
        transfer_number=number, product=product, from_warehouse=from_warehouse,
        to_warehouse=to_warehouse, quantity=out.quantity, unit_cost=out.unit_cost, note=note, created_by=user,
    )


@transaction.atomic
def adjust_stock(*, product, warehouse, counted_quantity, reason, note="", unit_cost=None, user=None):
    counted = _q(counted_quantity)
    if counted < 0:
        raise ValidationError("Counted quantity cannot be negative.")
    inventory = _lock_inventory(product, warehouse)
    previous = inventory.quantity
    difference = counted - previous
    if difference == 0:
        raise ValidationError("Counted quantity equals the system quantity; nothing to adjust.")

    number = DocumentSequence.next_number("ADJ")
    movement = apply_movement(
        product=product, warehouse=warehouse,
        movement_type=M.ADJUSTMENT_IN if difference > 0 else M.ADJUSTMENT_OUT,
        quantity=abs(difference), unit_cost=unit_cost, reference=number,
        note=note or StockAdjustment.Reason(reason).label, user=user,
    )
    return StockAdjustment.objects.create(
        adjustment_number=number, product=product, warehouse=warehouse, reason=reason,
        previous_quantity=previous, counted_quantity=counted, difference=difference,
        value_impact=_q(difference * movement.unit_cost), note=note, created_by=user,
    )
