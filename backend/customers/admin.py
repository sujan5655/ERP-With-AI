from django.contrib import admin

from .models import Customer


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "customer_type", "phone", "credit_limit", "is_active")
    list_filter = ("customer_type", "is_active")
    search_fields = ("name", "code", "phone")
