import csv
from decimal import Decimal

from django.http import HttpResponse
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from warehouses.models import Warehouse

from . import analytics as a


def money(label):
    return {"label": label, "type": "money"}


def num(label):
    return {"label": label, "type": "number"}


def text(label):
    return {"label": label, "type": "text"}


def build_report(kind, start, end, params):
    """Every report has the same shape: title, columns, rows, summary and optional chart."""
    if kind == "sales":
        trend = a.sales_trend(start, end, "month" if (end - start).days > 92 else "day")
        return {
            "title": "Sales summary",
            "summary": a.sales_summary(start, end),
            "columns": {"period": text("Period"), "orders": num("Invoices"), "revenue": money("Net sales"),
                        "profit": money("Gross profit")},
            "rows": trend,
            "chart": {"type": "line", "x": "period", "series": ["revenue", "profit"]},
        }
    if kind == "products":
        return {
            "title": "Product performance",
            "columns": {"product": text("Product"), "sku": text("SKU"), "category": text("Category"),
                        "quantity": num("Qty sold"), "revenue": money("Net sales"), "profit": money("Gross profit")},
            "rows": a.top_products(start, end, limit=int(params.get("limit", 50))),
            "chart": {"type": "bar", "x": "product", "series": ["revenue"]},
        }
    if kind == "customers":
        return {
            "title": "Sales by customer",
            "columns": {"customer": text("Customer"), "type": text("Type"), "orders": num("Invoices"),
                        "revenue": money("Net sales"), "invoiced": money("Invoiced (incl. VAT)"), "paid": money("Paid")},
            "rows": a.sales_by_customer(start, end),
        }
    if kind == "categories":
        return {
            "title": "Sales by category",
            "columns": {"category": text("Category"), "quantity": num("Qty sold"), "revenue": money("Net sales")},
            "rows": a.sales_by_category(start, end),
            "chart": {"type": "bar", "x": "category", "series": ["revenue"]},
        }
    if kind == "branches":
        return {
            "title": "Sales by branch",
            "columns": {"branch": text("Branch"), "orders": num("Invoices"), "revenue": money("Net sales"),
                        "profit": money("Gross profit")},
            "rows": a.sales_by_branch(start, end),
            "chart": {"type": "bar", "x": "branch", "series": ["revenue", "profit"]},
        }
    if kind == "profit-loss":
        trend = a.sales_trend(start, end, "month")
        s = a.sales_summary(start, end)
        rows = [{"period": r["period"], "revenue": r["revenue"], "cogs": r["revenue"] - r["profit"],
                 "profit": r["profit"],
                 "margin": round(float(r["profit"] / r["revenue"] * 100), 1) if r["revenue"] else 0}
                for r in trend]
        return {
            "title": "Gross profit by month",
            "summary": {"revenue": s["revenue"], "cogs": s["cogs"], "gross_profit": s["gross_profit"],
                        "gross_margin_percent": s["gross_margin_percent"]},
            "columns": {"period": text("Month"), "revenue": money("Net sales"), "cogs": money("Cost of goods sold"),
                        "profit": money("Gross profit"), "margin": num("Margin %")},
            "rows": rows,
            "chart": {"type": "bar", "x": "period", "series": ["revenue", "profit"]},
        }
    if kind == "inventory-valuation":
        wh = params.get("warehouse")
        data = a.inventory_valuation(Warehouse.objects.filter(pk=wh).first() if wh else None)
        return {
            "title": "Inventory valuation (weighted average cost)",
            "summary": data["total"],
            "columns": {"category": text("Category"), "units": num("Units"), "value": money("Cost value"),
                        "retail_value": money("Retail value")},
            "rows": data["by_category"],
            "secondary": {"title": "By warehouse", "columns": {"warehouse": text("Warehouse"), "skus": num("SKUs"),
                          "units": num("Units"), "value": money("Cost value"), "retail_value": money("Retail value")},
                          "rows": data["by_warehouse"]},
            "chart": {"type": "bar", "x": "category", "series": ["value"]},
        }
    if kind == "receivables":
        rows, totals = a.receivables_aging()
        cols = {"customer": text("Customer"), "invoices": num("Open invoices")}
        cols.update({key: money(label) for key, label in a.AGING_BUCKETS})
        cols["total"] = money("Total due")
        return {"title": "Receivables aging", "summary": totals, "columns": cols, "rows": rows, "date_free": True}
    if kind == "payables":
        rows = a.payables_summary()
        return {
            "title": "Payables by supplier",
            "summary": {"total_outstanding": sum((r["outstanding"] for r in rows), Decimal("0"))},
            "columns": {"supplier": text("Supplier"), "orders": num("Open bills"), "outstanding": money("Outstanding")},
            "rows": rows,
            "date_free": True,
        }
    if kind == "purchases":
        return {
            "title": "Purchases by supplier",
            "columns": {"supplier": text("Supplier"), "orders": num("Orders"), "total": money("Total"),
                        "vat": money("VAT"), "paid": money("Paid"), "outstanding": money("Outstanding")},
            "rows": a.purchases_by_supplier(start, end),
            "chart": {"type": "bar", "x": "supplier", "series": ["total"]},
        }
    if kind == "vat":
        s = a.vat_summary(start, end)
        return {
            "title": "VAT summary",
            "summary": s,
            "columns": {"line": text("Line"), "base": money("Taxable amount"), "vat": money("VAT")},
            "rows": [
                {"line": "Sales (output VAT)", "base": s["taxable_sales"], "vat": s["output_vat"]},
                {"line": "Purchases (input VAT)", "base": s["taxable_purchases"], "vat": s["input_vat"]},
                {"line": "Net VAT payable", "base": None, "vat": s["net_vat_payable"]},
            ],
        }
    if kind == "low-stock":
        return {
            "title": "Low stock",
            "columns": {"product": text("Product"), "sku": text("SKU"), "warehouse": text("Warehouse"),
                        "quantity": num("On hand"), "reorder_level": num("Reorder level")},
            "rows": a.low_stock(),
            "date_free": True,
        }
    raise NotFound(f"Unknown report '{kind}'.")


REPORTS = [
    ("sales", "Sales summary"), ("products", "Product performance"), ("customers", "Sales by customer"),
    ("categories", "Sales by category"), ("branches", "Sales by branch"), ("profit-loss", "Gross profit"),
    ("inventory-valuation", "Inventory valuation"), ("low-stock", "Low stock"), ("receivables", "Receivables aging"),
    ("payables", "Payables"), ("purchases", "Purchases by supplier"), ("vat", "VAT summary"),
]


class ReportListView(APIView):
    module = "reports"

    def get(self, request):
        return Response([{"key": k, "title": t} for k, t in REPORTS])


class ReportView(APIView):
    module = "reports"

    def get(self, request, kind):
        start, end = a.parse_range(request.query_params.get("start_date"), request.query_params.get("end_date"))
        report = build_report(kind, start, end, request.query_params)
        report.update({"key": kind, "start_date": start, "end_date": end})
        if request.query_params.get("export") == "csv":
            return self.as_csv(report)
        return Response(report)

    def as_csv(self, report):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="{report["key"]}_{report["start_date"]}_{report["end_date"]}.csv"'
        writer = csv.writer(response)
        keys = list(report["columns"])
        writer.writerow([report["columns"][k]["label"] for k in keys])
        for row in report["rows"]:
            writer.writerow(["" if row.get(k) is None else row.get(k) for k in keys])
        return response
