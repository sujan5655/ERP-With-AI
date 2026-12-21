from django.db import transaction
from rest_framework import serializers

from core.models import DocumentSequence
from products.models import Product
from suppliers.models import Supplier
from warehouses.models import Warehouse

from .models import PurchaseOrder, PurchaseOrderItem


class PurchaseOrderItemSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    remaining_quantity = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = [
            "id", "product", "product_name", "sku", "unit", "quantity", "received_quantity",
            "remaining_quantity", "unit_cost", "tax_rate", "subtotal", "tax_amount", "total",
        ]
        read_only_fields = ["received_quantity"]

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value

    def validate_unit_cost(self, value):
        if value < 0:
            raise serializers.ValidationError("Unit cost cannot be negative.")
        return value


class PurchaseOrderListSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_status = serializers.CharField(read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    item_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id", "order_number", "supplier", "supplier_name", "warehouse", "warehouse_name",
            "order_date", "expected_date", "status", "status_display", "payment_status",
            "grand_total", "amount_paid", "balance_due", "item_count", "created_at",
        ]


class PurchaseOrderSerializer(serializers.ModelSerializer):
    supplier = serializers.PrimaryKeyRelatedField(queryset=Supplier.objects.all())
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    items = PurchaseOrderItemSerializer(many=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    supplier_detail = serializers.SerializerMethodField()
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_status = serializers.CharField(read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)
    payments = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseOrder
        fields = [
            "id", "order_number", "supplier", "supplier_name", "supplier_detail", "warehouse",
            "warehouse_name", "order_date", "expected_date", "status", "status_display",
            "payment_status", "supplier_reference", "notes", "items", "subtotal", "tax_total",
            "grand_total", "amount_paid", "balance_due", "payments", "created_by_name",
            "confirmed_at", "received_at", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "order_number", "status", "subtotal", "tax_total", "grand_total", "amount_paid",
            "confirmed_at", "received_at", "created_at", "updated_at",
        ]

    def get_supplier_detail(self, obj):
        s = obj.supplier
        return {"name": s.name, "address": s.address, "phone": s.phone, "email": s.email,
                "tax_number": s.tax_number, "contact_person": s.contact_person}

    def get_payments(self, obj):
        return [
            {"id": p.id, "payment_number": p.payment_number, "amount": str(p.amount),
             "payment_method": p.get_payment_method_display(), "payment_date": p.payment_date,
             "status": p.status, "reference": p.reference}
            for p in obj.supplier_payments.all()
        ]

    def validate(self, attrs):
        if self.instance and self.instance.status != PurchaseOrder.Status.DRAFT:
            allowed = {"notes", "expected_date", "supplier_reference"}
            if set(attrs) - allowed:
                raise serializers.ValidationError(
                    "Only notes, expected date and supplier reference can change after confirmation."
                )
        items = attrs.get("items")
        if items is not None and not items:
            raise serializers.ValidationError({"items": "Add at least one item."})
        if items:
            products = [i["product"].id for i in items]
            if len(products) != len(set(products)):
                raise serializers.ValidationError({"items": "Each product can appear only once."})
        return attrs

    def _write_items(self, order, items):
        order.items.all().delete()
        PurchaseOrderItem.objects.bulk_create([
            PurchaseOrderItem(
                purchase_order=order, product=i["product"], quantity=i["quantity"],
                unit_cost=i["unit_cost"], tax_rate=i.get("tax_rate", i["product"].tax_rate),
            )
            for i in items
        ])
        order.recalculate_totals()

    @transaction.atomic
    def create(self, validated_data):
        items = validated_data.pop("items")
        validated_data["order_number"] = DocumentSequence.next_number("PO")
        order = PurchaseOrder.objects.create(**validated_data)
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
