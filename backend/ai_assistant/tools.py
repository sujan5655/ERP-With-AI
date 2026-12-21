"""ERP functions the assistant can call. Each returns JSON-serialisable data."""

from datetime import timedelta

from django.db.models import Q, Sum
from django.utils import timezone

from core.permissions import has_module_access
from customers.models import Customer
from inventory.models import Inventory
from purchasing.services import create_reorder_purchase_orders, reorder_suggestions
from reports import analytics as a

PERIODS = {"today": 0, "7d": 6, "30d": 29, "90d": 89, "365d": 364}


def _range(period="30d"):
    today = timezone.localdate()
    if period == "mtd":
        return today.replace(day=1), today
    if period == "ytd":
        return today.replace(month=1, day=1), today
    return today - timedelta(days=PERIODS.get(period, 29)), today


def sales_summary(period="30d", **_):
    start, end = _range(period)
    return {"period": f"{start} to {end}", **a.sales_summary(start, end)}


def top_products(period="30d", limit=5, **_):
    start, end = _range(period)
    return a.top_products(start, end, limit=min(int(limit), 20))


def sales_by_branch(period="30d", **_):
    start, end = _range(period)
    return a.sales_by_branch(start, end)


def low_stock(**_):
    return reorder_suggestions()


def receivables(**_):
    rows, totals = a.receivables_aging()
    return {"totals": totals, "customers": rows[:15]}


def inventory_value(**_):
    return a.inventory_valuation()


def kpis(**_):
    return a.kpis()


def product_stock(query="", **_):
    rows = Inventory.objects.filter(Q(product__name__icontains=query) | Q(product__sku__iexact=query))
    return [{"product": r.product.name, "sku": r.product.sku, "warehouse": r.warehouse.name,
             "quantity": r.quantity, "reorder_level": r.reorder_level, "selling_price": r.product.selling_price}
            for r in rows.select_related("product", "warehouse")[:20]]


def customer_lookup(query="", **_):
    customers = Customer.objects.filter(name__icontains=query)[:5]
    out = []
    for c in customers:
        open_ = c.sales_orders.filter(status="CONFIRMED")
        out.append({
            "customer": c.name, "phone": c.phone, "type": c.customer_type, "credit_limit": c.credit_limit,
            "lifetime_sales": open_.aggregate(v=Sum("grand_total"))["v"] or 0,
            "outstanding": sum((o.balance_due for o in open_), 0),
            "last_invoice": open_.order_by("-order_date").values_list("order_date", flat=True).first(),
        })
    return out


def draft_reorder_purchase_orders(user=None, **_):
    if not has_module_access(user, "purchasing", write=True):
        return {"error": "This user's role cannot create purchase orders."}
    orders = create_reorder_purchase_orders(user=user)
    return {"created": [{"order_number": o.order_number, "supplier": o.supplier.name,
                         "warehouse": o.warehouse.name, "total": o.grand_total, "lines": o.items.count()}
                        for o in orders],
            "note": "Drafts only. A user must review and confirm them in Purchasing."}


PERIOD_PARAM = {"type": "string", "enum": ["today", "7d", "30d", "90d", "mtd", "ytd", "365d"],
                "description": "Time window; default 30d"}

REGISTRY = {
    "kpis": (kpis, "Headline KPIs: month-to-date revenue, profit, receivables, payables, inventory value, low stock count.", {}),
    "sales_summary": (sales_summary, "Revenue, COGS, gross profit, margin, order count and average order value for a period.", {"period": PERIOD_PARAM}),
    "top_products": (top_products, "Best-selling products by net sales for a period.", {"period": PERIOD_PARAM, "limit": {"type": "integer"}}),
    "sales_by_branch": (sales_by_branch, "Net sales and profit per branch for a period.", {"period": PERIOD_PARAM}),
    "low_stock": (low_stock, "Products at or below reorder level with suggested reorder quantities and suppliers.", {}),
    "receivables": (receivables, "Money customers owe, with aging buckets and top debtors.", {}),
    "inventory_value": (inventory_value, "Inventory value at cost and retail, by warehouse and category.", {}),
    "product_stock": (product_stock, "Stock on hand per warehouse for a product name or SKU.", {"query": {"type": "string"}}),
    "customer_lookup": (customer_lookup, "Customer balance, credit limit and history by name.", {"query": {"type": "string"}}),
    "draft_reorder_purchase_orders": (
        draft_reorder_purchase_orders,
        "ACTION: create DRAFT purchase orders for all low-stock items that have a preferred supplier. "
        "Only call when the user explicitly asks to create/draft reorders.", {}),
}


def schemas():
    return [
        {"type": "function", "function": {
            "name": name, "description": desc,
            "parameters": {"type": "object", "properties": props, "required": []},
        }}
        for name, (_, desc, props) in REGISTRY.items()
    ]


def call(name, args, user):
    fn = REGISTRY.get(name, (None,))[0]
    if fn is None:
        return {"error": f"Unknown tool {name}"}
    return fn(user=user, **(args or {}))
