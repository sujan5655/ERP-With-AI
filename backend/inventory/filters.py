import django_filters
from django.db.models import F

from .models import Inventory, StockMovement


class InventoryFilter(django_filters.FilterSet):
    low_stock = django_filters.BooleanFilter(method="filter_low_stock")
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")

    class Meta:
        model = Inventory
        fields = ["warehouse", "product", "product__category", "warehouse__branch"]

    def filter_low_stock(self, qs, name, value):
        return qs.filter(quantity__lte=F("reorder_level")) if value else qs.filter(quantity__gt=F("reorder_level"))

    def filter_in_stock(self, qs, name, value):
        return qs.filter(quantity__gt=0) if value else qs.filter(quantity=0)


class StockMovementFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    date_to = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = StockMovement
        fields = ["warehouse", "product", "movement_type"]
