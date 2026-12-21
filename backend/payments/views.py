import django_filters
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from audit_logs.models import AuditLog
from audit_logs.services import log_action

from .models import Payment, SupplierPayment
from .serializers import PaymentSerializer, SupplierPaymentSerializer
from .services import record_customer_payment, record_supplier_payment, void_payment


def payment_filter(model, order_field):
    class F(django_filters.FilterSet):
        date_from = django_filters.DateFilter(field_name="payment_date", lookup_expr="gte")
        date_to = django_filters.DateFilter(field_name="payment_date", lookup_expr="lte")

        class Meta:
            fields = ["status", "payment_method", order_field]

    F.Meta.model = model
    return F


class _PaymentViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    module = "payments"
    ordering_fields = ["payment_date", "amount", "created_at"]
    order_field = ""
    record = None

    def perform_create(self, serializer):
        data = dict(serializer.validated_data)
        order = data.pop(self.order_field)
        payment = type(self).record(**{self.order_field: order}, user=self.request.user, **data)
        serializer.instance = payment
        log_action(
            request=self.request, action=AuditLog.Action.CREATE, model_name=type(payment).__name__,
            object_id=payment.pk, description=f"Recorded {payment.payment_number} of {payment.amount} on {order}",
        )

    @action(detail=True, methods=["post"])
    def void(self, request, pk=None):
        payment = void_payment(self.get_object(), reason=request.data.get("reason", ""))
        log_action(
            request=request, action=AuditLog.Action.STATUS, model_name=type(payment).__name__,
            object_id=payment.pk, description=f"Voided {payment.payment_number}",
        )
        return Response(self.get_serializer(payment).data)


class PaymentViewSet(_PaymentViewSet):
    serializer_class = PaymentSerializer
    filterset_class = payment_filter(Payment, "sales_order")
    search_fields = ["payment_number", "reference", "sales_order__invoice_number", "sales_order__customer__name"]
    order_field = "sales_order"
    record = staticmethod(record_customer_payment)

    def get_queryset(self):
        return Payment.objects.select_related("sales_order__customer", "recorded_by")


class SupplierPaymentViewSet(_PaymentViewSet):
    serializer_class = SupplierPaymentSerializer
    filterset_class = payment_filter(SupplierPayment, "purchase_order")
    search_fields = ["payment_number", "reference", "purchase_order__order_number", "purchase_order__supplier__name"]
    order_field = "purchase_order"
    record = staticmethod(record_supplier_payment)

    def get_queryset(self):
        return SupplierPayment.objects.select_related("purchase_order__supplier", "recorded_by")
