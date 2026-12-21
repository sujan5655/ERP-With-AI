from django.contrib import admin

from .models import Payment, SupplierPayment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("payment_number", "sales_order", "amount", "payment_method", "status", "payment_date")
    list_filter = ("status", "payment_method")


@admin.register(SupplierPayment)
class SupplierPaymentAdmin(admin.ModelAdmin):
    list_display = ("payment_number", "purchase_order", "amount", "payment_method", "status", "payment_date")
    list_filter = ("status", "payment_method")
