import django_filters
from django.db.models import Count, F
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from audit_logs.models import AuditLog
from audit_logs.services import log_action
from core.viewsets import AuditedModelViewSet

from .models import SalesOrder
from .serializers import SalesOrderListSerializer, SalesOrderSerializer
from .services import cancel_sales_order, confirm_sales_order


class SalesOrderFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name="order_date", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="order_date", lookup_expr="lte")
    payment_status = django_filters.ChoiceFilter(
        method="filter_payment_status",
        choices=[("UNPAID", "Unpaid"), ("PARTIAL", "Partial"), ("PAID", "Paid"), ("OVERDUE", "Overdue")],
    )

    class Meta:
        model = SalesOrder
        fields = ["status", "customer", "warehouse", "warehouse__branch"]

    def filter_payment_status(self, qs, name, value):
        qs = qs.filter(status=SalesOrder.Status.CONFIRMED)
        if value == "UNPAID":
            return qs.filter(amount_paid=0)
        if value == "PARTIAL":
            return qs.filter(amount_paid__gt=0, amount_paid__lt=F("grand_total"))
        if value == "PAID":
            return qs.filter(amount_paid__gte=F("grand_total"))
        if value == "OVERDUE":
            return qs.filter(amount_paid__lt=F("grand_total"), due_date__lt=timezone.localdate())
        return qs


class SalesOrderViewSet(AuditedModelViewSet):
    module = "sales"
    filterset_class = SalesOrderFilter
    search_fields = ["order_number", "invoice_number", "customer__name", "customer__phone", "notes"]
    ordering_fields = ["order_date", "grand_total", "created_at", "order_number", "due_date"]

    def get_serializer_class(self):
        return SalesOrderListSerializer if self.action == "list" else SalesOrderSerializer

    def get_queryset(self):
        qs = SalesOrder.objects.select_related("customer", "warehouse__branch", "created_by")
        if self.action == "list":
            return qs.annotate(item_count=Count("items")).order_by("-order_date", "-id")
        return qs.prefetch_related("items__product", "payments")

    def extra_save_kwargs(self, create):
        return {"created_by": self.request.user} if create else {}

    def perform_destroy(self, instance):
        if instance.status != SalesOrder.Status.DRAFT:
            raise ValidationError("Only drafts can be deleted. Cancel the invoice instead.")
        super().perform_destroy(instance)

    def _respond(self, request, order, verb):
        log_action(
            request=request, action=AuditLog.Action.STATUS, model_name="SalesOrder", object_id=order.pk,
            description=f"{verb} {order.invoice_number or order.order_number}", new_values={"status": order.status},
        )
        order = self.get_queryset().get(pk=order.pk)
        return Response(SalesOrderSerializer(order, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        order = confirm_sales_order(self.get_object().pk, user=request.user)
        return self._respond(request, order, "Issued invoice")

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        order = cancel_sales_order(self.get_object().pk, user=request.user, reason=request.data.get("reason", ""))
        return self._respond(request, order, "Cancelled")
