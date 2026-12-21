from datetime import timedelta

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from purchasing.models import PurchaseOrder
from reports import analytics as a
from sales.models import SalesOrder


class DashboardView(APIView):
    module = "dashboard"

    def get(self, request):
        today = timezone.localdate()
        start = today - timedelta(days=29)
        recent_sales = SalesOrder.objects.select_related("customer").exclude(status=SalesOrder.Status.CANCELLED)[:6]
        pending_pos = PurchaseOrder.objects.select_related("supplier").filter(
            status__in=[PurchaseOrder.Status.CONFIRMED, PurchaseOrder.Status.PARTIALLY_RECEIVED]
        ).order_by("expected_date")[:5]
        return Response({
            "kpis": a.kpis(),
            "sales_trend": a.sales_trend(start, today),
            "top_products": a.top_products(start, today, limit=5),
            "sales_by_branch": a.sales_by_branch(start, today),
            "sales_by_category": a.sales_by_category(start, today)[:6],
            "low_stock": a.low_stock(limit=8),
            "recent_sales": [
                {"id": o.id, "number": o.invoice_number or o.order_number, "customer": o.customer.name,
                 "date": o.order_date, "total": o.grand_total, "status": o.status, "payment_status": o.payment_status}
                for o in recent_sales
            ],
            "pending_purchase_orders": [
                {"id": p.id, "number": p.order_number, "supplier": p.supplier.name, "expected_date": p.expected_date,
                 "total": p.grand_total, "status": p.status, "overdue": bool(p.expected_date and p.expected_date < today)}
                for p in pending_pos
            ],
        })
