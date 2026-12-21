from django.contrib import admin

from .models import Inventory, StockAdjustment, StockMovement, StockTransfer


@admin.register(Inventory)
class InventoryAdmin(admin.ModelAdmin):
    list_display = ("product", "warehouse", "quantity", "average_cost", "reorder_level")
    list_filter = ("warehouse",)
    search_fields = ("product__name", "product__sku")


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ("created_at", "product", "warehouse", "movement_type", "quantity", "balance_after", "reference")
    list_filter = ("movement_type", "warehouse")
    search_fields = ("product__name", "reference")


admin.site.register(StockTransfer)
admin.site.register(StockAdjustment)
