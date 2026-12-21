from django.db.models import Count
from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from audit_logs.models import AuditLog
from audit_logs.services import log_action
from core.viewsets import AuditedModelViewSet

from .models import Branch, Company
from .serializers import BranchSerializer, CompanySerializer


class CompanyProfileView(generics.RetrieveUpdateAPIView):
    """GET/PATCH the company profile used on invoices and reports."""

    module = "settings"
    serializer_class = CompanySerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_object(self):
        return Company.current()

    def perform_update(self, serializer):
        company = serializer.save()
        log_action(
            request=self.request,
            action=AuditLog.Action.UPDATE,
            model_name="Company",
            object_id=company.pk,
            description="Updated company profile",
            new_values={k: str(v) for k, v in serializer.validated_data.items() if k != "logo"},
        )


class BranchViewSet(AuditedModelViewSet):
    module = "warehouses"
    serializer_class = BranchSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ["is_active"]
    search_fields = ["name", "code", "address", "phone"]
    ordering_fields = ["name", "code", "created_at"]

    def get_queryset(self):
        return Branch.objects.annotate(
            warehouse_count=Count("warehouses", distinct=True),
            employee_count=Count("employees", distinct=True),
        ).order_by("name")

    def extra_save_kwargs(self, create):
        return {"company": Company.current()} if create else {}
