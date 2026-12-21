from django.contrib.auth import authenticate, password_validation
from rest_framework import serializers

from core.permissions import permissions_for

from .models import Account


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["email"].lower(),
            password=attrs["password"],
        )
        if user is None:
            raise serializers.ValidationError("Invalid email or password.")
        attrs["user"] = user
        return attrs


class MeSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="get_full_name", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    branch_name = serializers.CharField(source="branch.name", default=None, read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", default=None, read_only=True)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = [
            "id", "email", "first_name", "last_name", "full_name", "phone", "job_title",
            "role", "role_display", "branch", "branch_name", "warehouse", "warehouse_name",
            "permissions", "last_login",
        ]
        read_only_fields = [
            "id", "email", "role", "branch", "warehouse", "last_login",
        ]

    def get_permissions(self, obj):
        return permissions_for(obj)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        password_validation.validate_password(value, self.context["request"].user)
        return value


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    full_name = serializers.CharField(source="get_full_name", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    branch_name = serializers.CharField(source="branch.name", default=None, read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", default=None, read_only=True)

    class Meta:
        model = Account
        fields = [
            "id", "email", "first_name", "last_name", "full_name", "phone", "job_title",
            "role", "role_display", "branch", "branch_name", "warehouse", "warehouse_name",
            "is_active", "password", "last_login", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "last_login", "created_at", "updated_at"]

    def validate_email(self, value):
        return value.lower()

    def validate_role(self, value):
        request = self.context.get("request")
        if value == Account.Role.SUPER_ADMIN and request and not request.user.is_superuser \
                and request.user.role != Account.Role.SUPER_ADMIN:
            raise serializers.ValidationError("Only a super admin can grant the Super Admin role.")
        return value

    def validate(self, attrs):
        password = attrs.get("password")
        if not self.instance and not password:
            raise serializers.ValidationError({"password": "A password is required for new users."})
        if password:
            password_validation.validate_password(password)
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = Account(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance
