from rest_framework import serializers

from .models import Branch, Company


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = [
            "id", "name", "code", "legal_name", "pan_number", "email", "phone", "website",
            "address", "logo", "currency", "default_tax_rate", "invoice_terms",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class BranchSerializer(serializers.ModelSerializer):
    warehouse_count = serializers.IntegerField(read_only=True)
    employee_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Branch
        fields = [
            "id", "name", "code", "photo", "email", "phone", "address", "is_active",
            "warehouse_count", "employee_count", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        value = value.strip().upper()
        qs = Branch.objects.filter(company=Company.current(), code=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A branch with this code already exists.")
        return value
