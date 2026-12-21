from django.contrib.auth import get_user_model
from django.db.models import Q

from .models import Notification


def _recipients(roles, warehouse=None):
    User = get_user_model()
    q = Q(role__in=roles) | Q(is_superuser=True)
    if warehouse is not None:
        q |= Q(role="WAREHOUSE_MANAGER", warehouse=warehouse) | Q(role="BRANCH_MANAGER", branch=warehouse.branch)
    return User.objects.filter(q, is_active=True).distinct()


def notify(users, *, notification_type, title, message, link="", dedupe_key=""):
    """Create one notification per user, skipping users who still have an unread one with the same key."""
    created = 0
    for user in users:
        if dedupe_key and Notification.objects.filter(user=user, dedupe_key=dedupe_key, is_read=False).exists():
            continue
        Notification.objects.create(
            user=user, notification_type=notification_type, title=title, message=message,
            link=link, dedupe_key=dedupe_key,
        )
        created += 1
    return created


def notify_low_stock(inventory_id):
    from inventory.models import Inventory

    inv = Inventory.objects.select_related("product", "warehouse__branch").filter(pk=inventory_id).first()
    if inv is None or not inv.is_low:
        return 0
    status = "out of stock" if inv.quantity <= 0 else f"down to {inv.quantity:g} {inv.product.unit}"
    return notify(
        _recipients(["SUPER_ADMIN", "COMPANY_ADMIN"], warehouse=inv.warehouse),
        notification_type=Notification.NotificationType.LOW_STOCK,
        title=f"Low stock: {inv.product.name}",
        message=f"{inv.product.name} ({inv.product.sku}) in {inv.warehouse.name} is {status} "
                f"(reorder level {inv.reorder_level}).",
        link="/inventory?low_stock=true",
        dedupe_key=f"low_stock:{inv.pk}",
    )
