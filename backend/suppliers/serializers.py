from rest_framework import serializers

from .models import Supplier


class SupplierSerializer(serializers.ModelSerializer):
    total_purchased = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    outstanding_balance = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    open_orders = serializers.IntegerField(read_only=True)

    class Meta:
        model = Supplier
        fields = [
            "id", "name", "code", "contact_person", "email", "phone", "address", "tax_number",
            "payment_terms_days", "notes", "is_active", "total_purchased", "outstanding_balance",
            "open_orders", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        return value.strip().upper()
