from django.contrib import admin

from .models import PurchaseOrder, PurchaseOrderItem


class ItemInline(admin.TabularInline):
    model = PurchaseOrderItem
    extra = 0


@admin.register(PurchaseOrder)
class PurchaseOrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "supplier", "warehouse", "order_date", "status", "grand_total", "amount_paid")
    list_filter = ("status", "warehouse")
    search_fields = ("order_number", "supplier__name")
    inlines = [ItemInline]
