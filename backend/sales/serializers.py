from django.db import transaction
from rest_framework import serializers

from core.models import DocumentSequence
from customers.models import Customer
from products.models import Product
from warehouses.models import Warehouse

from .models import SalesOrder, SalesOrderItem


class SalesOrderItemSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    tax_rate = serializers.DecimalField(max_digits=5, decimal_places=2, required=False)
    gross_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = SalesOrderItem
        fields = [
            "id", "product", "product_name", "sku", "unit", "quantity", "unit_price", "discount_percent",
            "tax_rate", "unit_cost", "gross_amount", "discount_amount", "tax_amount", "total",
        ]
        read_only_fields = ["unit_cost"]

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value

    def validate_discount_percent(self, value):
        if not 0 <= value <= 100:
            raise serializers.ValidationError("Discount must be between 0 and 100%.")
        return value


class SalesOrderListSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_status = serializers.CharField(read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    item_count = serializers.IntegerField(read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)

    class Meta:
        model = SalesOrder
        fields = [
            "id", "order_number", "invoice_number", "customer", "customer_name", "warehouse",
            "warehouse_name", "order_date", "due_date", "status", "status_display", "payment_status",
            "grand_total", "amount_paid", "balance_due", "item_count", "created_by_name", "created_at",
        ]


class SalesOrderSerializer(serializers.ModelSerializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    items = SalesOrderItemSerializer(many=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_detail = serializers.SerializerMethodField()
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    branch_name = serializers.CharField(source="warehouse.branch.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_status = serializers.CharField(read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    gross_profit = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)
    payments = serializers.SerializerMethodField()

    class Meta:
        model = SalesOrder
        fields = [
            "id", "order_number", "invoice_number", "customer", "customer_name", "customer_detail",
            "warehouse", "warehouse_name", "branch_name", "order_date", "due_date", "status",
            "status_display", "payment_status", "notes", "items", "subtotal", "discount_total",
            "tax_total", "grand_total", "cost_total", "gross_profit", "amount_paid", "balance_due",
            "payments", "created_by_name", "confirmed_at", "cancelled_at", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "order_number", "invoice_number", "status", "subtotal", "discount_total", "tax_total",
            "grand_total", "cost_total", "amount_paid", "confirmed_at", "cancelled_at", "created_at", "updated_at",
        ]

    def get_customer_detail(self, obj):
        c = obj.customer
        return {"name": c.name, "code": c.code, "address": c.address, "phone": c.phone,
                "email": c.email, "tax_number": c.tax_number}

    def get_payments(self, obj):
        return [
            {"id": p.id, "payment_number": p.payment_number, "amount": str(p.amount),
             "payment_method": p.get_payment_method_display(), "payment_date": p.payment_date,
             "status": p.status, "reference": p.reference}
            for p in obj.payments.all()
        ]

    def validate(self, attrs):
        if self.instance and self.instance.status != SalesOrder.Status.DRAFT:
            if set(attrs) - {"notes", "due_date"}:
                raise serializers.ValidationError("Only notes and due date can change after invoicing.")
        items = attrs.get("items")
        if items is not None and not items:
            raise serializers.ValidationError({"items": "Add at least one item."})
        if items:
            ids = [i["product"].id for i in items]
            if len(ids) != len(set(ids)):
                raise serializers.ValidationError({"items": "Each product can appear only once."})
            inactive = [i["product"].name for i in items if not i["product"].is_active]
            if inactive:
                raise serializers.ValidationError({"items": f"Inactive product(s): {', '.join(inactive)}"})
        return attrs

    def _write_items(self, order, items):
        order.items.all().delete()
        SalesOrderItem.objects.bulk_create([
            SalesOrderItem(
                sales_order=order, product=i["product"], quantity=i["quantity"],
                unit_price=i.get("unit_price", i["product"].selling_price),
                discount_percent=i.get("discount_percent", 0),
                tax_rate=i.get("tax_rate", i["product"].tax_rate),
                unit_cost=i["product"].cost_price,
            )
            for i in items
        ])
        order.recalculate_totals()

    @transaction.atomic
    def create(self, validated_data):
        items = validated_data.pop("items")
        validated_data["order_number"] = DocumentSequence.next_number("SO")
        order = SalesOrder.objects.create(**validated_data)
        self._write_items(order, items)
        return order

    @transaction.atomic
    def update(self, instance, validated_data):
        items = validated_data.pop("items", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        if items is not None:
            self._write_items(instance, items)
        return instance
