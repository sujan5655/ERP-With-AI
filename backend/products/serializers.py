from rest_framework import serializers

from .models import Brand, Category, Product


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "description", "image", "is_active", "product_count",
                  "created_at", "updated_at"]
        read_only_fields = ["id", "slug", "created_at", "updated_at"]


class BrandSerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Brand
        fields = ["id", "name", "slug", "description", "logo", "is_active", "product_count",
                  "created_at", "updated_at"]
        read_only_fields = ["id", "slug", "created_at", "updated_at"]


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    brand_name = serializers.CharField(source="brand.name", default=None, read_only=True)
    preferred_supplier_name = serializers.CharField(source="preferred_supplier.name", default=None, read_only=True)
    stock_on_hand = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    margin_percent = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "sku", "barcode", "description", "image", "category", "category_name",
            "brand", "brand_name", "preferred_supplier", "preferred_supplier_name", "cost_price",
            "selling_price", "tax_rate", "reorder_level", "unit", "is_active", "stock_on_hand",
            "margin_percent", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def get_margin_percent(self, obj):
        if not obj.selling_price:
            return None
        return round(float((obj.selling_price - obj.cost_price) / obj.selling_price * 100), 1)

    def validate_sku(self, value):
        return value.strip().upper()

    def validate(self, attrs):
        cost = attrs.get("cost_price", getattr(self.instance, "cost_price", None))
        price = attrs.get("selling_price", getattr(self.instance, "selling_price", None))
        if cost is not None and cost < 0 or price is not None and price < 0:
            raise serializers.ValidationError("Prices cannot be negative.")
        return attrs
