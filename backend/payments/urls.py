from rest_framework.routers import DefaultRouter

from .views import PaymentViewSet, SupplierPaymentViewSet

router = DefaultRouter()
router.register("received", PaymentViewSet, basename="payment")
router.register("supplier", SupplierPaymentViewSet, basename="supplier-payment")

urlpatterns = router.urls
