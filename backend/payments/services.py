from django.db import transaction
from rest_framework.exceptions import ValidationError

from core.models import DocumentSequence
from purchasing.models import PurchaseOrder
from sales.models import SalesOrder

from .models import Payment, PaymentStatus, SupplierPayment


@transaction.atomic
def record_customer_payment(*, sales_order, user=None, **data):
    order = SalesOrder.objects.select_for_update().get(pk=sales_order.pk)
    if order.status != SalesOrder.Status.CONFIRMED:
        raise ValidationError("Payments can only be recorded against issued invoices.")
    amount = data["amount"]
    if amount <= 0:
        raise ValidationError("Amount must be greater than zero.")
    if amount > order.balance_due:
        raise ValidationError(f"Amount exceeds the balance due ({order.balance_due}).")
    payment = Payment.objects.create(
        sales_order=order, payment_number=DocumentSequence.next_number("RCPT"), recorded_by=user, **data
    )
    order.amount_paid += amount
    order.save(update_fields=["amount_paid", "updated_at"])
    return payment


@transaction.atomic
def record_supplier_payment(*, purchase_order, user=None, **data):
    order = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    if order.status not in PurchaseOrder.BILLABLE:
        raise ValidationError("Payments can only be recorded against confirmed purchase orders.")
    amount = data["amount"]
    if amount <= 0:
        raise ValidationError("Amount must be greater than zero.")
    if amount > order.balance_due:
        raise ValidationError(f"Amount exceeds the balance due ({order.balance_due}).")
    payment = SupplierPayment.objects.create(
        purchase_order=order, payment_number=DocumentSequence.next_number("PAY"), recorded_by=user, **data
    )
    order.amount_paid += amount
    order.save(update_fields=["amount_paid", "updated_at"])
    return payment


@transaction.atomic
def void_payment(payment, reason=""):
    model = type(payment)
    payment = model.objects.select_for_update().get(pk=payment.pk)
    if payment.status == PaymentStatus.VOID:
        raise ValidationError("Payment is already void.")
    order_field = "sales_order" if model is Payment else "purchase_order"
    order_model = SalesOrder if model is Payment else PurchaseOrder
    order = order_model.objects.select_for_update().get(pk=getattr(payment, f"{order_field}_id"))
    order.amount_paid -= payment.amount
    order.save(update_fields=["amount_paid", "updated_at"])
    payment.status = PaymentStatus.VOID
    payment.void_reason = reason
    payment.save(update_fields=["status", "void_reason", "updated_at"])
    return payment
