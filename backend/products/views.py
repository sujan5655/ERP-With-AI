from decimal import Decimal

from django.db.models import Count, DecimalField, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from core.viewsets import AuditedModelViewSet

from .models import Brand, Category, Product
from .serializers import BrandSerializer, CategorySerializer, ProductSerializer

PARSERS = [JSONParser, MultiPartParser, FormParser]


class CategoryViewSet(AuditedModelViewSet):
    module = "catalog"
    serializer_class = CategorySerializer
    parser_classes = PARSERS
    filterset_fields = ["is_active"]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at"]

    def get_queryset(self):
        return Category.objects.annotate(product_count=Count("products")).order_by("name")


class BrandViewSet(AuditedModelViewSet):
    module = "catalog"
    serializer_class = BrandSerializer
    parser_classes = PARSERS
    filterset_fields = ["is_active"]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at"]

    def get_queryset(self):
        return Brand.objects.annotate(product_count=Count("products")).order_by("name")


class ProductViewSet(AuditedModelViewSet):
    module = "catalog"
    serializer_class = ProductSerializer
    parser_classes = PARSERS
    filterset_fields = ["category", "brand", "preferred_supplier", "is_active", "unit"]
    search_fields = ["name", "sku", "barcode", "description"]
    ordering_fields = ["name", "sku", "selling_price", "cost_price", "stock_on_hand", "created_at"]

    def get_queryset(self):
        return (
            Product.objects.select_related("category", "brand", "preferred_supplier")
            .annotate(
                stock_on_hand=Coalesce(
                    Sum("inventory_records__quantity"),
                    Value(Decimal("0")),
                    output_field=DecimalField(max_digits=14, decimal_places=2),
                )
            )
            .order_by("name")
        )
