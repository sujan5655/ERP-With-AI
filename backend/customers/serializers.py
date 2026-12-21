from rest_framework import serializers

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    total_sales = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    outstanding_balance = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    order_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Customer
        fields = [
            "id", "name", "code", "customer_type", "email", "phone", "address", "tax_number",
            "credit_limit", "payment_terms_days", "notes", "is_active", "total_sales",
            "outstanding_balance", "order_count", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        return value.strip().upper()
