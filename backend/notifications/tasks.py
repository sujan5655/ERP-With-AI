from celery import shared_task
from django.db.models import F
from django.utils import timezone

from inventory.models import Inventory
from sales.models import SalesOrder

from .models import Notification
from .services import _recipients, notify, notify_low_stock


@shared_task
def scan_low_stock():
    ids = Inventory.objects.filter(quantity__lte=F("reorder_level"), product__is_active=True).values_list("id", flat=True)
    created = sum(notify_low_stock(pk) for pk in ids)
    return {"low_stock_items": len(ids), "notifications_created": created}


@shared_task
def scan_overdue_invoices():
    overdue = SalesOrder.objects.select_related("customer").filter(
        status=SalesOrder.Status.CONFIRMED, amount_paid__lt=F("grand_total"), due_date__lt=timezone.localdate()
    )
    users = list(_recipients(["SUPER_ADMIN", "COMPANY_ADMIN", "ACCOUNTANT"]))
    created = 0
    for order in overdue:
        days = (timezone.localdate() - order.due_date).days
        created += notify(
            users,
            notification_type=Notification.NotificationType.OVERDUE,
            title=f"Overdue: {order.invoice_number}",
            message=f"{order.customer.name} owes {order.balance_due} on {order.invoice_number}, "
                    f"{days} day(s) past due.",
            link=f"/sales/{order.pk}",
            dedupe_key=f"overdue:{order.pk}",
        )
    return {"overdue_invoices": overdue.count(), "notifications_created": created}
