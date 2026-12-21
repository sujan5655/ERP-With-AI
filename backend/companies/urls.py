from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import BranchViewSet, CompanyProfileView

router = DefaultRouter()
router.register("branches", BranchViewSet, basename="branch")

urlpatterns = [path("profile/", CompanyProfileView.as_view(), name="company-profile")] + router.urls
