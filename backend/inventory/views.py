from django.db.models import DecimalField, ExpressionWrapper, F
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from audit_logs.models import AuditLog
from audit_logs.services import log_action

from .filters import InventoryFilter, StockMovementFilter
from .models import Inventory, StockAdjustment, StockMovement, StockTransfer
from .serializers import (
    InventorySerializer,
    StockAdjustmentSerializer,
    StockMovementSerializer,
    StockTransferSerializer,
)
from .services import adjust_stock, transfer_stock


class InventoryViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin,
                       mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Stock levels. Quantities change only through movements; reorder level and bin are editable."""

    module = "inventory"
    serializer_class = InventorySerializer
    filterset_class = InventoryFilter
    search_fields = ["product__name", "product__sku", "product__barcode", "warehouse__name", "bin_location"]
    ordering_fields = ["quantity", "value", "product__name", "warehouse__name", "updated_at"]

    def get_queryset(self):
        return (
            Inventory.objects.select_related("product__category", "warehouse")
            .annotate(value=ExpressionWrapper(
                F("quantity") * F("average_cost"), output_field=DecimalField(max_digits=16, decimal_places=2)
            ))
            .order_by("product__name", "warehouse__name")
        )

    def perform_update(self, serializer):
        instance = serializer.save()
        log_action(
            request=self.request, action=AuditLog.Action.UPDATE, model_name="Inventory",
            object_id=instance.pk, description=f"Updated stock settings for {instance}",
            new_values={k: str(v) for k, v in serializer.validated_data.items()},
        )

    @action(detail=False, methods=["get"], url_path="reorder-suggestions")
    def reorder_suggestions(self, request):
        from purchasing.services import reorder_suggestions

        return Response(reorder_suggestions())

    @action(detail=False, methods=["post"], url_path="generate-reorder-pos")
    def generate_reorder_pos(self, request):
        from core.permissions import has_module_access
        from purchasing.services import create_reorder_purchase_orders

        if not has_module_access(request.user, "purchasing", write=True):
            return Response({"detail": "You need purchasing access to create purchase orders."}, status=403)
        orders = create_reorder_purchase_orders(user=request.user)
        return Response(
            {"created": len(orders), "orders": [{"id": o.id, "order_number": o.order_number,
                                                 "supplier": o.supplier.name} for o in orders]},
            status=status.HTTP_201_CREATED,
        )


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    module = "inventory"
    serializer_class = StockMovementSerializer
    filterset_class = StockMovementFilter
    search_fields = ["product__name", "product__sku", "reference", "note"]
    ordering_fields = ["created_at", "quantity"]

    def get_queryset(self):
        return StockMovement.objects.select_related("product", "warehouse", "created_by")


class StockTransferViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    module = "inventory"
    serializer_class = StockTransferSerializer
    filterset_fields = ["product", "from_warehouse", "to_warehouse"]
    search_fields = ["transfer_number", "product__name", "note"]
    ordering_fields = ["created_at"]

    def get_queryset(self):
        return StockTransfer.objects.select_related("product", "from_warehouse", "to_warehouse", "created_by")

    def perform_create(self, serializer):
        data = serializer.validated_data
        transfer = transfer_stock(
            product=data["product"], from_warehouse=data["from_warehouse"], to_warehouse=data["to_warehouse"],
            quantity=data["quantity"], note=data.get("note", ""), user=self.request.user,
        )
        serializer.instance = transfer
        log_action(
            request=self.request, action=AuditLog.Action.CREATE, model_name="StockTransfer",
            object_id=transfer.pk,
            description=f"{transfer.transfer_number}: {transfer.quantity} × {transfer.product.name} "
                        f"{transfer.from_warehouse.name} → {transfer.to_warehouse.name}",
        )


class StockAdjustmentViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    module = "inventory"
    serializer_class = StockAdjustmentSerializer
    filterset_fields = ["product", "warehouse", "reason"]
    search_fields = ["adjustment_number", "product__name", "note"]
    ordering_fields = ["created_at"]

    def get_queryset(self):
        return StockAdjustment.objects.select_related("product", "warehouse", "created_by")

    def perform_create(self, serializer):
        data = serializer.validated_data
        adjustment = adjust_stock(
            product=data["product"], warehouse=data["warehouse"], counted_quantity=data["counted_quantity"],
            reason=data["reason"], note=data.get("note", ""), unit_cost=data.get("unit_cost"),
            user=self.request.user,
        )
        serializer.instance = adjustment
        log_action(
            request=self.request, action=AuditLog.Action.CREATE, model_name="StockAdjustment",
            object_id=adjustment.pk,
            description=f"{adjustment.adjustment_number}: {adjustment.product.name} in "
                        f"{adjustment.warehouse.name} {adjustment.previous_quantity} → {adjustment.counted_quantity}",
        )
