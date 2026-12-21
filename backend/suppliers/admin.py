from django.contrib import admin

from .models import Supplier


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "contact_person", "phone", "is_active")
    search_fields = ("name", "code")
