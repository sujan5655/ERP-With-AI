"""
Read-only business analytics shared by the dashboard, reports and AI assistant.

Revenue = net sales (after discounts, before VAT) on issued invoices.
COGS    = average cost captured when each invoice was issued.
"""

from collections import OrderedDict
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDate, TruncMonth
from django.utils import timezone

from inventory.models import Inventory
from purchasing.models import PurchaseOrder
from sales.models import SalesOrder, SalesOrderItem

MONEY = DecimalField(max_digits=18, decimal_places=2)
ZERO = Value(Decimal("0"), output_field=MONEY)
S = SalesOrder.Status


def _round(value):
    return Decimal(value or 0).quantize(Decimal("0.01"))


def _sum(expr):
    return Coalesce(Sum(expr, output_field=MONEY), ZERO)


def parse_range(start=None, end=None, default_days=30):
    today = timezone.localdate()
    end = date.fromisoformat(end) if end else today
    start = date.fromisoformat(start) if start else end - timedelta(days=default_days - 1)
    if start > end:
        start, end = end, start
    return start, end


def invoices(start, end, branch=None):
    qs = SalesOrder.objects.filter(status=S.CONFIRMED, order_date__range=(start, end))
    if branch:
        qs = qs.filter(warehouse__branch=branch)
    return qs


def sales_summary(start, end, branch=None):
    agg = invoices(start, end, branch).aggregate(
        gross=_sum("subtotal"),
        discount=_sum("discount_total"),
        tax=_sum("tax_total"),
        total=_sum("grand_total"),
        cogs=_sum("cost_total"),
        collected=_sum("amount_paid"),
        orders=Count("id"),
    )
    revenue = agg["gross"] - agg["discount"]
    profit = revenue - agg["cogs"]
    return {
        "revenue": revenue,
        "discounts": agg["discount"],
        "vat_collected": agg["tax"],
        "invoiced_total": agg["total"],
        "cogs": agg["cogs"],
        "gross_profit": profit,
        "gross_margin_percent": round(float(profit / revenue * 100), 1) if revenue else 0.0,
        "orders": agg["orders"],
        "average_order_value": (revenue / agg["orders"]).quantize(Decimal("0.01")) if agg["orders"] else Decimal("0"),
        "collected": agg["collected"],
    }


def sales_trend(start, end, granularity="day", branch=None):
    trunc = TruncMonth if granularity == "month" else TruncDate
    rows = (
        invoices(start, end, branch)
        .annotate(period=trunc("order_date"))
        .values("period")
        .annotate(revenue=_sum(F("subtotal") - F("discount_total")), profit=_sum(F("subtotal") - F("discount_total") - F("cost_total")), orders=Count("id"))
        .order_by("period")
    )
    found = {r["period"]: r for r in rows}
    series = []
    if granularity == "month":
        cursor = start.replace(day=1)
        while cursor <= end:
            r = found.get(cursor, {})
            series.append({"period": cursor.strftime("%Y-%m"), "revenue": r.get("revenue", Decimal("0")),
                           "profit": r.get("profit", Decimal("0")), "orders": r.get("orders", 0)})
            cursor = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
    else:
        cursor = start
        while cursor <= end:
            r = found.get(cursor, {})
            series.append({"period": cursor.isoformat(), "revenue": r.get("revenue", Decimal("0")),
                           "profit": r.get("profit", Decimal("0")), "orders": r.get("orders", 0)})
            cursor += timedelta(days=1)
    return series


def _line_net():
    gross = F("quantity") * F("unit_price")
    return ExpressionWrapper(gross - gross * F("discount_percent") / 100, output_field=MONEY)


def top_products(start, end, limit=10, branch=None):
    qs = SalesOrderItem.objects.filter(sales_order__status=S.CONFIRMED, sales_order__order_date__range=(start, end))
    if branch:
        qs = qs.filter(sales_order__warehouse__branch=branch)
    rows = (
        qs.values("product_id", "product__name", "product__sku", "product__category__name")
        .annotate(revenue=_sum(_line_net()), cogs=_sum(F("quantity") * F("unit_cost")), qty=_sum("quantity"))
        .order_by("-revenue")[:limit]
    )
    return [
        {"product_id": r["product_id"], "product": r["product__name"], "sku": r["product__sku"],
         "category": r["product__category__name"], "quantity": r["qty"], "revenue": _round(r["revenue"]),
         "profit": _round(r["revenue"] - r["cogs"])}
        for r in rows
    ]


def sales_by_category(start, end):
    rows = (
        SalesOrderItem.objects.filter(sales_order__status=S.CONFIRMED, sales_order__order_date__range=(start, end))
        .values("product__category__name")
        .annotate(revenue=_sum(_line_net()), qty=_sum("quantity"))
        .order_by("-revenue")
    )
    return [{"category": r["product__category__name"], "revenue": _round(r["revenue"]), "quantity": r["qty"]}
            for r in rows]


def sales_by_branch(start, end):
    rows = (
        invoices(start, end)
        .values("warehouse__branch__name")
        .annotate(revenue=_sum(F("subtotal") - F("discount_total")), profit=_sum(F("subtotal") - F("discount_total") - F("cost_total")), orders=Count("id"))
        .order_by("-revenue")
    )
    return [{"branch": r["warehouse__branch__name"], "revenue": r["revenue"], "profit": r["profit"],
             "orders": r["orders"]} for r in rows]


def sales_by_customer(start, end, limit=None):
    rows = (
        invoices(start, end)
        .values("customer_id", "customer__name", "customer__customer_type")
        .annotate(revenue=_sum(F("subtotal") - F("discount_total")), invoiced=_sum("grand_total"),
                  paid=_sum("amount_paid"), orders=Count("id"))
        .order_by("-revenue")
    )
    if limit:
        rows = rows[:limit]
    return [{"customer": r["customer__name"], "type": r["customer__customer_type"], "orders": r["orders"],
             "revenue": r["revenue"], "invoiced": r["invoiced"], "paid": r["paid"]} for r in rows]


AGING_BUCKETS = [("current", "Not due"), ("d1_30", "1–30 days"), ("d31_60", "31–60 days"),
                 ("d61_90", "61–90 days"), ("d90_plus", "90+ days")]


def _bucket(days_overdue):
    if days_overdue <= 0:
        return "current"
    if days_overdue <= 30:
        return "d1_30"
    if days_overdue <= 60:
        return "d31_60"
    if days_overdue <= 90:
        return "d61_90"
    return "d90_plus"


def receivables_aging():
    today = timezone.localdate()
    open_invoices = SalesOrder.objects.select_related("customer").filter(
        status=S.CONFIRMED, amount_paid__lt=F("grand_total")
    )
    customers = OrderedDict()
    totals = {key: Decimal("0") for key, _ in AGING_BUCKETS}
    for inv in open_invoices.order_by("customer__name"):
        due = inv.due_date or inv.order_date
        key = _bucket((today - due).days)
        row = customers.setdefault(inv.customer_id, {"customer": inv.customer.name, "phone": inv.customer.phone,
                                                     **{k: Decimal("0") for k, _ in AGING_BUCKETS},
                                                     "total": Decimal("0"), "invoices": 0})
        row[key] += inv.balance_due
        row["total"] += inv.balance_due
        row["invoices"] += 1
        totals[key] += inv.balance_due
    totals["total"] = sum(totals.values())
    return list(customers.values()), totals


def payables_summary():
    rows = (
        PurchaseOrder.objects.filter(status__in=PurchaseOrder.BILLABLE, amount_paid__lt=F("grand_total"))
        .values("supplier__name")
        .annotate(outstanding=_sum(F("grand_total") - F("amount_paid")), orders=Count("id"))
        .order_by("-outstanding")
    )
    return [{"supplier": r["supplier__name"], "orders": r["orders"], "outstanding": r["outstanding"]} for r in rows]


def inventory_valuation(warehouse=None):
    qs = Inventory.objects.filter(quantity__gt=0)
    if warehouse:
        qs = qs.filter(warehouse=warehouse)
    value = ExpressionWrapper(F("quantity") * F("average_cost"), output_field=MONEY)
    retail = ExpressionWrapper(F("quantity") * F("product__selling_price"), output_field=MONEY)
    by_wh = (
        qs.values("warehouse__name").annotate(units=_sum("quantity"), value=_sum(value), retail_value=_sum(retail),
                                              skus=Count("id")).order_by("-value")
    )
    by_cat = (
        qs.values("product__category__name").annotate(units=_sum("quantity"), value=_sum(value),
                                                      retail_value=_sum(retail)).order_by("-value")
    )
    total = {k: _round(v) for k, v in qs.aggregate(units=_sum("quantity"), value=_sum(value), retail_value=_sum(retail)).items()}
    return {
        "total": total,
        "by_warehouse": [{"warehouse": r["warehouse__name"], "skus": r["skus"], "units": r["units"],
                          "value": _round(r["value"]), "retail_value": _round(r["retail_value"])} for r in by_wh],
        "by_category": [{"category": r["product__category__name"], "units": r["units"], "value": _round(r["value"]),
                         "retail_value": _round(r["retail_value"])} for r in by_cat],
    }


def low_stock(limit=None):
    qs = (
        Inventory.objects.select_related("product", "warehouse")
        .filter(quantity__lte=F("reorder_level"), product__is_active=True)
        .order_by("quantity", "product__name")
    )
    if limit:
        qs = qs[:limit]
    return [{"id": i.id, "product_id": i.product_id, "product": i.product.name, "sku": i.product.sku,
             "warehouse": i.warehouse.name, "quantity": i.quantity, "reorder_level": i.reorder_level}
            for i in qs]


def purchases_by_supplier(start, end):
    rows = (
        PurchaseOrder.objects.filter(status__in=PurchaseOrder.BILLABLE, order_date__range=(start, end))
        .values("supplier__name")
        .annotate(orders=Count("id"), total=_sum("grand_total"), tax=_sum("tax_total"), paid=_sum("amount_paid"))
        .order_by("-total")
    )
    return [{"supplier": r["supplier__name"], "orders": r["orders"], "total": r["total"], "vat": r["tax"],
             "paid": r["paid"], "outstanding": r["total"] - r["paid"]} for r in rows]


def vat_summary(start, end):
    output_vat = invoices(start, end).aggregate(v=_sum("tax_total"), base=_sum(F("subtotal") - F("discount_total")))
    input_vat = PurchaseOrder.objects.filter(
        status__in=PurchaseOrder.BILLABLE, order_date__range=(start, end)
    ).aggregate(v=_sum("tax_total"), base=_sum("subtotal"))
    return {
        "taxable_sales": output_vat["base"], "output_vat": output_vat["v"],
        "taxable_purchases": input_vat["base"], "input_vat": input_vat["v"],
        "net_vat_payable": output_vat["v"] - input_vat["v"],
    }


def kpis():
    today = timezone.localdate()
    month_start = today.replace(day=1)
    prev_end = month_start - timedelta(days=1)
    prev_start = prev_end.replace(day=1)
    # compare like-for-like: same number of days into previous month
    prev_same_day = min(prev_start + (today - month_start), prev_end)
    this_month = sales_summary(month_start, today)
    last_month = sales_summary(prev_start, prev_same_day)
    _, aging = receivables_aging()
    overdue = aging["total"] - aging["current"]
    payable = sum((p["outstanding"] for p in payables_summary()), Decimal("0"))
    valuation = inventory_valuation()["total"]

    def change(cur, prev):
        return round(float((cur - prev) / prev * 100), 1) if prev else None

    return {
        "revenue_mtd": this_month["revenue"],
        "revenue_change": change(this_month["revenue"], last_month["revenue"]),
        "gross_profit_mtd": this_month["gross_profit"],
        "gross_margin_mtd": this_month["gross_margin_percent"],
        "orders_mtd": this_month["orders"],
        "orders_change": change(Decimal(this_month["orders"]), Decimal(last_month["orders"])),
        "receivables": aging["total"],
        "overdue_receivables": overdue,
        "payables": payable,
        "inventory_value": valuation["value"],
        "inventory_units": valuation["units"],
        "low_stock_count": Inventory.objects.filter(quantity__lte=F("reorder_level"), product__is_active=True).count(),
        "open_purchase_orders": PurchaseOrder.objects.filter(
            status__in=[PurchaseOrder.Status.CONFIRMED, PurchaseOrder.Status.PARTIALLY_RECEIVED]).count(),
        "draft_sales_orders": SalesOrder.objects.filter(status=S.DRAFT).count(),
        "pending_receipts_value": PurchaseOrder.objects.filter(
            status__in=[PurchaseOrder.Status.CONFIRMED, PurchaseOrder.Status.PARTIALLY_RECEIVED]
        ).aggregate(v=_sum("grand_total"))["v"],
        "today_revenue": sales_summary(today, today)["revenue"],
        "active_customers_mtd": invoices(month_start, today).values("customer").distinct().count(),
        "unpaid_invoices": SalesOrder.objects.filter(status=S.CONFIRMED, amount_paid__lt=F("grand_total")).count(),
        "overdue_invoices": SalesOrder.objects.filter(
            Q(status=S.CONFIRMED) & Q(amount_paid__lt=F("grand_total")) & Q(due_date__lt=today)).count(),
    }
