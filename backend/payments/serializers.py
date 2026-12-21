from rest_framework import serializers

from purchasing.models import PurchaseOrder
from sales.models import SalesOrder

from .models import Payment, SupplierPayment

COMMON = [
    "id", "payment_number", "amount", "payment_method", "payment_method_display", "status",
    "payment_date", "reference", "notes", "void_reason", "recorded_by_name", "created_at",
]


class PaymentSerializer(serializers.ModelSerializer):
    sales_order = serializers.PrimaryKeyRelatedField(queryset=SalesOrder.objects.all())
    invoice_number = serializers.CharField(source="sales_order.invoice_number", read_only=True)
    customer_name = serializers.CharField(source="sales_order.customer.name", read_only=True)
    payment_method_display = serializers.CharField(source="get_payment_method_display", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.get_full_name", default=None, read_only=True)

    class Meta:
        model = Payment
        fields = COMMON + ["sales_order", "invoice_number", "customer_name"]
        read_only_fields = ["id", "payment_number", "status", "void_reason", "created_at"]


class SupplierPaymentSerializer(serializers.ModelSerializer):
    purchase_order = serializers.PrimaryKeyRelatedField(queryset=PurchaseOrder.objects.all())
    order_number = serializers.CharField(source="purchase_order.order_number", read_only=True)
    supplier_name = serializers.CharField(source="purchase_order.supplier.name", read_only=True)
    payment_method_display = serializers.CharField(source="get_payment_method_display", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.get_full_name", default=None, read_only=True)

    class Meta:
        model = SupplierPayment
        fields = COMMON + ["purchase_order", "order_number", "supplier_name"]
        read_only_fields = ["id", "payment_number", "status", "void_reason", "created_at"]
