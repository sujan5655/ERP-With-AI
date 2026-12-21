from decimal import Decimal

from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from core.viewsets import AuditedModelViewSet

from .models import Warehouse
from .serializers import WarehouseSerializer

MONEY = DecimalField(max_digits=16, decimal_places=2)


class WarehouseViewSet(AuditedModelViewSet):
    module = "warehouses"
    serializer_class = WarehouseSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ["branch", "is_active"]
    search_fields = ["name", "code", "address", "manager_name"]
    ordering_fields = ["name", "code", "created_at"]

    def get_queryset(self):
        return Warehouse.objects.select_related("branch").annotate(
            total_units=Coalesce(Sum("inventory_records__quantity"), Value(Decimal("0")), output_field=MONEY),
            stock_value=Coalesce(
                Sum(F("inventory_records__quantity") * F("inventory_records__average_cost")),
                Value(Decimal("0")),
                output_field=MONEY,
            ),
            sku_count=Count("inventory_records", filter=Q(inventory_records__quantity__gt=0)),
        ).order_by("name")
