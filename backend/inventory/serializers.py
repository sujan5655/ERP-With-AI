from rest_framework import serializers

from products.models import Product
from warehouses.models import Warehouse

from .models import Inventory, StockAdjustment, StockMovement, StockTransfer


class InventorySerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    category_name = serializers.CharField(source="product.category.name", read_only=True)
    selling_price = serializers.DecimalField(source="product.selling_price", max_digits=12, decimal_places=2, read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    stock_value = serializers.DecimalField(source="value", max_digits=16, decimal_places=2, read_only=True)
    is_low = serializers.BooleanField(read_only=True)

    class Meta:
        model = Inventory
        fields = [
            "id", "product", "product_name", "sku", "unit", "category_name", "selling_price",
            "warehouse", "warehouse_name", "quantity", "average_cost", "stock_value",
            "reorder_level", "bin_location", "is_low", "updated_at",
        ]
        read_only_fields = [
            "id", "product", "warehouse", "quantity", "average_cost", "stock_value", "is_low", "updated_at",
        ]


class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    movement_type_display = serializers.CharField(source="get_movement_type_display", read_only=True)
    signed_quantity = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id", "product", "product_name", "sku", "warehouse", "warehouse_name", "movement_type",
            "movement_type_display", "quantity", "signed_quantity", "unit_cost", "balance_after",
            "reference", "note", "created_by_name", "created_at",
        ]


class StockTransferSerializer(serializers.ModelSerializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(is_active=True))
    from_warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.filter(is_active=True))
    to_warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.filter(is_active=True))
    product_name = serializers.CharField(source="product.name", read_only=True)
    from_warehouse_name = serializers.CharField(source="from_warehouse.name", read_only=True)
    to_warehouse_name = serializers.CharField(source="to_warehouse.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)

    class Meta:
        model = StockTransfer
        fields = [
            "id", "transfer_number", "product", "product_name", "from_warehouse", "from_warehouse_name",
            "to_warehouse", "to_warehouse_name", "quantity", "unit_cost", "note", "created_by_name", "created_at",
        ]
        read_only_fields = ["id", "transfer_number", "unit_cost", "created_at"]


class StockAdjustmentSerializer(serializers.ModelSerializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.filter(is_active=True))
    product_name = serializers.CharField(source="product.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", default=None, read_only=True)
    unit_cost = serializers.DecimalField(max_digits=12, decimal_places=2, write_only=True, required=False)

    class Meta:
        model = StockAdjustment
        fields = [
            "id", "adjustment_number", "product", "product_name", "warehouse", "warehouse_name",
            "reason", "reason_display", "previous_quantity", "counted_quantity", "difference",
            "value_impact", "unit_cost", "note", "created_by_name", "created_at",
        ]
        read_only_fields = [
            "id", "adjustment_number", "previous_quantity", "difference", "value_impact", "created_at",
        ]
