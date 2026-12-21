from django.urls import path

from .views import ReportListView, ReportView

urlpatterns = [
    path("", ReportListView.as_view(), name="report-list"),
    path("<slug:kind>/", ReportView.as_view(), name="report"),
]
