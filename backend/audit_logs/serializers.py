from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_email = serializers.CharField(source="user.email", default=None, read_only=True)
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            "id", "user", "user_email", "user_name", "action", "model_name", "object_id",
            "description", "old_values", "new_values", "ip_address", "created_at",
        ]

    def get_user_name(self, obj):
        return obj.user.get_full_name() if obj.user else "System"
