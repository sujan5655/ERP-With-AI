from django.contrib import admin

from .models import SalesOrder, SalesOrderItem


class ItemInline(admin.TabularInline):
    model = SalesOrderItem
    extra = 0


@admin.register(SalesOrder)
class SalesOrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "invoice_number", "customer", "order_date", "status", "grand_total", "amount_paid")
    list_filter = ("status", "warehouse")
    search_fields = ("order_number", "invoice_number", "customer__name")
    inlines = [ItemInline]
