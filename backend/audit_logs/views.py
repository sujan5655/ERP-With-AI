from rest_framework import viewsets

from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    module = "audit"
    serializer_class = AuditLogSerializer
    queryset = AuditLog.objects.select_related("user")
    filterset_fields = {
        "action": ["exact"],
        "model_name": ["exact"],
        "user": ["exact"],
        "created_at": ["date__gte", "date__lte"],
    }
    search_fields = ["description", "model_name", "object_id", "user__email"]
    ordering_fields = ["created_at"]
