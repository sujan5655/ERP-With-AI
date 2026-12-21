from decimal import Decimal

from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce

from core.viewsets import AuditedModelViewSet

from .models import Supplier
from .serializers import SupplierSerializer

MONEY = DecimalField(max_digits=16, decimal_places=2)
BILLED = ["CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"]


class SupplierViewSet(AuditedModelViewSet):
    module = "suppliers"
    serializer_class = SupplierSerializer
    filterset_fields = ["is_active"]
    search_fields = ["name", "code", "contact_person", "email", "phone", "tax_number"]
    ordering_fields = ["name", "code", "created_at", "outstanding_balance", "total_purchased"]

    def get_queryset(self):
        billed = Q(purchase_orders__status__in=BILLED)
        return Supplier.objects.annotate(
            total_purchased=Coalesce(Sum("purchase_orders__grand_total", filter=billed), Value(Decimal("0")), output_field=MONEY),
            outstanding_balance=Coalesce(
                Sum(F("purchase_orders__grand_total") - F("purchase_orders__amount_paid"), filter=billed),
                Value(Decimal("0")),
                output_field=MONEY,
            ),
            open_orders=Count("purchase_orders", filter=Q(purchase_orders__status__in=["DRAFT", "CONFIRMED", "PARTIALLY_RECEIVED"])),
        ).order_by("name")
