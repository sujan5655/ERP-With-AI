from django.contrib.auth.models import update_last_login
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from audit_logs.models import AuditLog
from audit_logs.services import log_action
from companies.models import Company
from core.viewsets import AuditedModelViewSet

from .models import Account
from .serializers import ChangePasswordSerializer, LoginSerializer, MeSerializer, UserSerializer


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        refresh = RefreshToken.for_user(user)
        update_last_login(None, user)
        log_action(
            request=request, user=user, action=AuditLog.Action.LOGIN,
            model_name="Account", object_id=user.pk, description=f"{user.email} signed in",
        )
        return Response({
            "user": MeSerializer(user).data,
            "tokens": {"access": str(refresh.access_token), "refresh": str(refresh)},
        })


class RefreshView(TokenRefreshView):
    permission_classes = [AllowAny]


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = request.data.get("refresh")
        if token:
            try:
                RefreshToken(token).blacklist()
            except TokenError:
                pass
        log_action(
            request=request, action=AuditLog.Action.LOGOUT, model_name="Account",
            object_id=request.user.pk, description=f"{request.user.email} signed out",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = MeSerializer

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        log_action(
            request=request, action=AuditLog.Action.UPDATE, model_name="Account",
            object_id=request.user.pk, description="Changed own password",
        )
        return Response({"detail": "Password updated."})


class UserViewSet(AuditedModelViewSet):
    module = "users"
    serializer_class = UserSerializer
    audit_exclude = ("created_at", "updated_at", "last_login")
    filterset_fields = ["role", "branch", "warehouse", "is_active"]
    search_fields = ["email", "first_name", "last_name", "phone", "job_title"]
    ordering_fields = ["first_name", "email", "role", "created_at", "last_login"]

    def get_queryset(self):
        return Account.objects.select_related("branch", "warehouse").order_by("first_name")

    def extra_save_kwargs(self, create):
        return {"company": Company.current()} if create else {}

    def perform_destroy(self, instance):
        if instance == self.request.user:
            raise ValidationError("You cannot delete your own account.")
        # Users referenced by documents are deactivated rather than deleted.
        if instance.audit_logs.exists():
            instance.is_active = False
            instance.save(update_fields=["is_active"])
            log_action(
                request=self.request, action=AuditLog.Action.UPDATE, model_name="Account",
                object_id=instance.pk, description=f"Deactivated user {instance.email}",
            )
            return
        super().perform_destroy(instance)
