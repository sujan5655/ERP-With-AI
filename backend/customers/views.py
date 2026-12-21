from decimal import Decimal

from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce

from core.viewsets import AuditedModelViewSet

from .models import Customer
from .serializers import CustomerSerializer

MONEY = DecimalField(max_digits=16, decimal_places=2)


class CustomerViewSet(AuditedModelViewSet):
    module = "customers"
    serializer_class = CustomerSerializer
    filterset_fields = ["is_active", "customer_type"]
    search_fields = ["name", "code", "email", "phone", "tax_number"]
    ordering_fields = ["name", "code", "created_at", "outstanding_balance", "total_sales"]

    def get_queryset(self):
        confirmed = Q(sales_orders__status="CONFIRMED")
        return Customer.objects.annotate(
            total_sales=Coalesce(Sum("sales_orders__grand_total", filter=confirmed), Value(Decimal("0")), output_field=MONEY),
            outstanding_balance=Coalesce(
                Sum(F("sales_orders__grand_total") - F("sales_orders__amount_paid"), filter=confirmed),
                Value(Decimal("0")),
                output_field=MONEY,
            ),
            order_count=Count("sales_orders", filter=confirmed),
        ).order_by("name")
