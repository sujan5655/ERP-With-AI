from rest_framework.routers import DefaultRouter

from .views import InventoryViewSet, StockAdjustmentViewSet, StockMovementViewSet, StockTransferViewSet

router = DefaultRouter()
router.register("stock", InventoryViewSet, basename="inventory")
router.register("movements", StockMovementViewSet, basename="stock-movement")
router.register("transfers", StockTransferViewSet, basename="stock-transfer")
router.register("adjustments", StockAdjustmentViewSet, basename="stock-adjustment")

urlpatterns = router.urls
