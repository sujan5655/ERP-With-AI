from django.contrib import admin

from .models import Brand, Category, Product

admin.site.register(Category)
admin.site.register(Brand)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "sku", "category", "brand", "cost_price", "selling_price", "is_active")
    list_filter = ("category", "brand", "is_active")
    search_fields = ("name", "sku", "barcode")
