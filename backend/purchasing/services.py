from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.models import DocumentSequence
from inventory.models import Inventory, StockMovement
from inventory.services import apply_movement

from .models import PurchaseOrder, PurchaseOrderItem

S = PurchaseOrder.Status


def _locked(order_id):
    try:
        return PurchaseOrder.objects.select_for_update().get(pk=order_id)
    except PurchaseOrder.DoesNotExist:
        raise ValidationError("Purchase order not found.")


@transaction.atomic
def confirm_purchase_order(order_id, user=None):
    order = _locked(order_id)
    if order.status != S.DRAFT:
        raise ValidationError("Only draft purchase orders can be confirmed.")
    if not order.items.exists():
        raise ValidationError("Add at least one item before confirming.")
    order.recalculate_totals(save=False)
    order.status = S.CONFIRMED
    order.confirmed_at = timezone.now()
    order.save()
    return order


@transaction.atomic
def receive_purchase_order(order_id, lines=None, user=None):
    """Receive goods. `lines` = [{"item": id, "quantity": n}]; None receives everything outstanding."""
    order = _locked(order_id)
    if order.status not in (S.CONFIRMED, S.PARTIALLY_RECEIVED):
        raise ValidationError("Only ordered or partially received purchase orders can be received.")

    items = {item.id: item for item in order.items.select_related("product").select_for_update()}
    if lines is None:
        to_receive = [(item, item.remaining_quantity) for item in items.values() if item.remaining_quantity > 0]
    else:
        to_receive = []
        for line in lines:
            item = items.get(int(line.get("item", 0)))
            if item is None:
                raise ValidationError(f"Item {line.get('item')} is not on this order.")
            qty = Decimal(str(line.get("quantity", 0)))
            if qty < 0:
                raise ValidationError("Received quantity cannot be negative.")
            if qty > item.remaining_quantity:
                raise ValidationError(
                    f"Cannot receive {qty} of {item.product.name}; only {item.remaining_quantity} outstanding."
                )
            if qty > 0:
                to_receive.append((item, qty))

    if not to_receive:
        raise ValidationError("Nothing to receive.")

    for item, qty in to_receive:
        apply_movement(
            product=item.product, warehouse=order.warehouse, movement_type=StockMovement.MovementType.PURCHASE,
            quantity=qty, unit_cost=item.unit_cost, reference=order.order_number,
            note=f"Goods received from {order.supplier.name}", user=user,
        )
        item.received_quantity += qty
        item.save(update_fields=["received_quantity"])

    fully = all(i.received_quantity >= i.quantity for i in items.values())
    order.status = S.RECEIVED if fully else S.PARTIALLY_RECEIVED
    if fully:
        order.received_at = timezone.now()
    order.save(update_fields=["status", "received_at", "updated_at"])
    return order


@transaction.atomic
def cancel_purchase_order(order_id, user=None):
    order = _locked(order_id)
    if order.status not in (S.DRAFT, S.CONFIRMED):
        raise ValidationError("Only draft or ordered (not yet received) purchase orders can be cancelled.")
    if order.amount_paid > 0:
        raise ValidationError("This order has payments recorded. Void the payments first.")
    order.status = S.CANCELLED
    order.save(update_fields=["status", "updated_at"])
    return order


def reorder_suggestions():
    """Low-stock lines with a suggested order quantity (top up to 2× reorder level)."""
    on_order = defaultdict(Decimal)
    open_items = PurchaseOrderItem.objects.filter(
        purchase_order__status__in=[S.DRAFT, S.CONFIRMED, S.PARTIALLY_RECEIVED]
    ).values("product_id", "purchase_order__warehouse_id", "quantity", "received_quantity")
    for row in open_items:
        on_order[(row["product_id"], row["purchase_order__warehouse_id"])] += row["quantity"] - row["received_quantity"]

    rows = (
        Inventory.objects.select_related("product__preferred_supplier", "warehouse")
        .filter(quantity__lte=F("reorder_level"), product__is_active=True, warehouse__is_active=True)
        .order_by("quantity")
    )
    suggestions = []
    for inv in rows:
        incoming = on_order[(inv.product_id, inv.warehouse_id)]
        target = Decimal(max(inv.reorder_level * 2, 1))
        suggested = max(target - inv.quantity - incoming, Decimal("0"))
        supplier = inv.product.preferred_supplier
        suggestions.append({
            "inventory_id": inv.id,
            "product_id": inv.product_id,
            "product": inv.product.name,
            "sku": inv.product.sku,
            "warehouse_id": inv.warehouse_id,
            "warehouse": inv.warehouse.name,
            "quantity": str(inv.quantity),
            "reorder_level": inv.reorder_level,
            "on_order": str(incoming),
            "suggested_quantity": str(suggested),
            "unit_cost": str(inv.product.cost_price),
            "supplier_id": supplier.id if supplier else None,
            "supplier": supplier.name if supplier else None,
            "priority": "HIGH" if inv.quantity <= inv.reorder_level / 2 else "MEDIUM",
        })
    return suggestions


@transaction.atomic
def create_reorder_purchase_orders(user=None):
    """Draft one PO per (supplier, warehouse) for every low-stock line that has a preferred supplier."""
    from products.models import Product
    from suppliers.models import Supplier
    from warehouses.models import Warehouse

    groups = defaultdict(list)
    for s in reorder_suggestions():
        if s["supplier_id"] and Decimal(s["suggested_quantity"]) > 0:
            groups[(s["supplier_id"], s["warehouse_id"])].append(s)

    created = []
    today = timezone.localdate()
    for (supplier_id, warehouse_id), lines in groups.items():
        supplier = Supplier.objects.get(pk=supplier_id)
        order = PurchaseOrder.objects.create(
            order_number=DocumentSequence.next_number("PO"),
            supplier=supplier,
            warehouse=Warehouse.objects.get(pk=warehouse_id),
            order_date=today,
            expected_date=today + timedelta(days=7),
            notes="Auto-generated from low-stock reorder suggestions.",
            created_by=user,
        )
        for line in lines:
            product = Product.objects.get(pk=line["product_id"])
            PurchaseOrderItem.objects.create(
                purchase_order=order, product=product, quantity=Decimal(line["suggested_quantity"]),
                unit_cost=product.cost_price, tax_rate=product.tax_rate,
            )
        order.recalculate_totals()
        created.append(order)
    return created
