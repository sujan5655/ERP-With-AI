import django_filters
from django.db.models import Count
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from audit_logs.models import AuditLog
from audit_logs.services import log_action
from core.viewsets import AuditedModelViewSet

from .models import PurchaseOrder
from .serializers import PurchaseOrderListSerializer, PurchaseOrderSerializer
from .services import cancel_purchase_order, confirm_purchase_order, receive_purchase_order


class PurchaseOrderFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name="order_date", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="order_date", lookup_expr="lte")
    status__in = django_filters.BaseInFilter(field_name="status")

    class Meta:
        model = PurchaseOrder
        fields = ["status", "supplier", "warehouse"]


class PurchaseOrderViewSet(AuditedModelViewSet):
    module = "purchasing"
    filterset_class = PurchaseOrderFilter
    search_fields = ["order_number", "supplier__name", "supplier_reference", "notes"]
    ordering_fields = ["order_date", "grand_total", "created_at", "order_number"]

    def get_serializer_class(self):
        return PurchaseOrderListSerializer if self.action == "list" else PurchaseOrderSerializer

    def get_queryset(self):
        qs = PurchaseOrder.objects.select_related("supplier", "warehouse", "created_by")
        if self.action == "list":
            return qs.annotate(item_count=Count("items")).order_by("-order_date", "-id")
        return qs.prefetch_related("items__product", "supplier_payments")

    def extra_save_kwargs(self, create):
        return {"created_by": self.request.user} if create else {}

    def perform_destroy(self, instance):
        if instance.status != PurchaseOrder.Status.DRAFT:
            raise ValidationError("Only draft purchase orders can be deleted. Cancel it instead.")
        super().perform_destroy(instance)

    def _transition(self, request, fn, verb, **kwargs):
        order = fn(self.get_object().pk, user=request.user, **kwargs)
        log_action(
            request=request, action=AuditLog.Action.STATUS, model_name="PurchaseOrder",
            object_id=order.pk, description=f"{verb} purchase order {order.order_number}",
            new_values={"status": order.status},
        )
        order = self.get_queryset().get(pk=order.pk)
        return Response(PurchaseOrderSerializer(order, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        return self._transition(request, confirm_purchase_order, "Confirmed")

    @action(detail=True, methods=["post"])
    def receive(self, request, pk=None):
        lines = request.data.get("lines")
        if lines is not None and not isinstance(lines, list):
            return Response({"detail": "lines must be a list."}, status=status.HTTP_400_BAD_REQUEST)
        return self._transition(request, receive_purchase_order, "Received goods for", lines=lines)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, cancel_purchase_order, "Cancelled")
