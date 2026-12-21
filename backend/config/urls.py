from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from core.views import health_check

admin.site.site_header = "Retail ERP Administration"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
    path("api/auth/", include("accounts.urls")),
    path("api/company/", include("companies.urls")),
    path("api/warehouses/", include("warehouses.urls")),
    path("api/catalog/", include("products.urls")),
    path("api/inventory/", include("inventory.urls")),
    path("api/suppliers/", include("suppliers.urls")),
    path("api/purchasing/", include("purchasing.urls")),
    path("api/customers/", include("customers.urls")),
    path("api/sales/", include("sales.urls")),
    path("api/payments/", include("payments.urls")),
    path("api/dashboard/", include("dashboard.urls")),
    path("api/reports/", include("reports.urls")),
    path("api/audit-logs/", include("audit_logs.urls")),
    path("api/notifications/", include("notifications.urls")),
    path("api/ai/", include("ai_assistant.urls")),
]

# In production nginx serves /media from the shared volume.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
