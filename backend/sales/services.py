from datetime import timedelta

from django.db import transaction
from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.models import DocumentSequence
from inventory.models import StockMovement
from inventory.services import apply_movement

from .models import SalesOrder

S = SalesOrder.Status
M = StockMovement.MovementType


def _locked(order_id):
    try:
        return SalesOrder.objects.select_for_update().select_related("customer", "warehouse").get(pk=order_id)
    except SalesOrder.DoesNotExist:
        raise ValidationError("Sales order not found.")


def customer_outstanding(customer, exclude_order=None):
    qs = customer.sales_orders.filter(status=S.CONFIRMED)
    if exclude_order:
        qs = qs.exclude(pk=exclude_order.pk)
    return qs.aggregate(v=Sum(F("grand_total") - F("amount_paid")))["v"] or 0


@transaction.atomic
def confirm_sales_order(order_id, user=None):
    """Issue the invoice: deduct stock at average cost and lock prices."""
    order = _locked(order_id)
    if order.status != S.DRAFT:
        raise ValidationError("Only draft orders can be invoiced.")
    items = list(order.items.select_related("product").select_for_update())
    if not items:
        raise ValidationError("Add at least one item before invoicing.")

    order.recalculate_totals(save=False)
    customer = order.customer
    if not customer.is_active:
        raise ValidationError(f"Customer {customer.name} is inactive.")
    if customer.credit_limit > 0:
        exposure = customer_outstanding(customer) + order.grand_total
        if exposure > customer.credit_limit:
            raise ValidationError(
                f"Credit limit exceeded for {customer.name}: limit {customer.credit_limit}, "
                f"outstanding + this invoice = {exposure:.2f}."
            )

    for item in items:
        movement = apply_movement(
            product=item.product, warehouse=order.warehouse, movement_type=M.SALE, quantity=item.quantity,
            reference=order.order_number, note=f"Invoice to {customer.name}", user=user,
        )
        item.unit_cost = movement.unit_cost
        item.save(update_fields=["unit_cost"])

    order.recalculate_totals(save=False)
    order.status = S.CONFIRMED
    order.invoice_number = DocumentSequence.next_number("INV")
    order.confirmed_at = timezone.now()
    if not order.due_date:
        order.due_date = order.order_date + timedelta(days=customer.payment_terms_days)
    order.save()
    return order


@transaction.atomic
def cancel_sales_order(order_id, user=None, reason=""):
    order = _locked(order_id)
    if order.status == S.CANCELLED:
        raise ValidationError("Order is already cancelled.")
    if order.status == S.CONFIRMED:
        if order.amount_paid > 0:
            raise ValidationError("This invoice has payments. Void or refund the payments first.")
        for item in order.items.select_related("product"):
            apply_movement(
                product=item.product, warehouse=order.warehouse, movement_type=M.SALE_RETURN,
                quantity=item.quantity, unit_cost=item.unit_cost, reference=order.order_number,
                note=f"Invoice {order.invoice_number} cancelled. {reason}".strip(), user=user,
            )
    order.status = S.CANCELLED
    order.cancelled_at = timezone.now()
    if reason:
        order.notes = f"{order.notes}\nCancelled: {reason}".strip()
    order.save(update_fields=["status", "cancelled_at", "notes", "updated_at"])
    return order
