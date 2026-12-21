from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Account
from companies.models import Branch, Company
from customers.models import Customer
from inventory.models import Inventory, StockMovement
from products.models import Category, Product
from suppliers.models import Supplier
from warehouses.models import Warehouse


class ERPFlowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        company = Company.current()
        branch = Branch.objects.create(company=company, name="Kathmandu", code="KTM")
        cls.wh = Warehouse.objects.create(branch=branch, name="Main", code="WH1")
        cls.wh2 = Warehouse.objects.create(branch=branch, name="Store", code="WH2")
        cat = Category.objects.create(name="Phones")
        cls.supplier = Supplier.objects.create(name="Everest", code="SUP1")
        cls.product = Product.objects.create(name="Phone", sku="P1", category=cat, cost_price=100,
                                             selling_price=150, tax_rate=13, reorder_level=5,
                                             preferred_supplier=cls.supplier)
        cls.customer = Customer.objects.create(name="ACME", code="C1", credit_limit=0, payment_terms_days=30)
        cls.admin = Account.objects.create_superuser("admin@test.com", "Ad", "Min", "Pass@12345")
        cls.sales = Account.objects.create_user("sales@test.com", "Sa", "Les", "Pass@12345", role="SALES_STAFF")

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def _po(self, qty, cost):
        r = self.api.post("/api/purchasing/orders/", {
            "supplier": self.supplier.id, "warehouse": self.wh.id, "order_date": str(date.today()),
            "items": [{"product": self.product.id, "quantity": qty, "unit_cost": cost}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def _receive(self, qty, cost):
        po = self._po(qty, cost)
        self.assertEqual(self.api.post(f"/api/purchasing/orders/{po['id']}/confirm/").status_code, 200)
        r = self.api.post(f"/api/purchasing/orders/{po['id']}/receive/", {}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def _so(self, qty, customer=None):
        r = self.api.post("/api/sales/orders/", {
            "customer": (customer or self.customer).id, "warehouse": self.wh.id, "order_date": str(date.today()),
            "items": [{"product": self.product.id, "quantity": qty}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def inv(self, wh=None):
        return Inventory.objects.get(product=self.product, warehouse=wh or self.wh)

    def test_login_and_me(self):
        api = APIClient()
        r = api.post("/api/auth/login/", {"email": "admin@test.com", "password": "Pass@12345"}, format="json")
        self.assertEqual(r.status_code, 200)
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['tokens']['access']}")
        me = api.get("/api/auth/me/").data
        self.assertEqual(me["permissions"]["purchasing"], "rw")
        bad = api.post("/api/auth/login/", {"email": "admin@test.com", "password": "nope"}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_purchase_receipt_updates_stock_and_average_cost(self):
        self._receive(10, 100)
        self._receive(10, 120)
        inv = self.inv()
        self.assertEqual(inv.quantity, Decimal("20"))
        self.assertEqual(inv.average_cost, Decimal("110.00"))

    def test_partial_receipt(self):
        po = self._po(10, 100)
        self.api.post(f"/api/purchasing/orders/{po['id']}/confirm/")
        item = po["items"][0]["id"]
        r = self.api.post(f"/api/purchasing/orders/{po['id']}/receive/", {"lines": [{"item": item, "quantity": 4}]}, format="json")
        self.assertEqual(r.data["status"], "PARTIALLY_RECEIVED")
        r = self.api.post(f"/api/purchasing/orders/{po['id']}/receive/", {"lines": [{"item": item, "quantity": 7}]}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.api.post(f"/api/purchasing/orders/{po['id']}/receive/", {}, format="json")
        self.assertEqual(r.data["status"], "RECEIVED")
        self.assertEqual(self.inv().quantity, Decimal("10"))

    def test_sale_invoice_deducts_stock_and_records_cost(self):
        self._receive(10, 100)
        so = self._so(3)
        self.assertEqual(Decimal(so["grand_total"]), Decimal("508.50"))  # 3*150 + 13%
        r = self.api.post(f"/api/sales/orders/{so['id']}/confirm/")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data["invoice_number"].startswith("INV-"))
        self.assertEqual(r.data["due_date"], str(date.today() + timedelta(days=30)))
        self.assertEqual(Decimal(r.data["cost_total"]), Decimal("300.00"))
        self.assertEqual(self.inv().quantity, Decimal("7"))

    def test_insufficient_stock_blocks_invoice(self):
        self._receive(2, 100)
        so = self._so(5)
        r = self.api.post(f"/api/sales/orders/{so['id']}/confirm/")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Insufficient stock", r.data["detail"])
        self.assertEqual(self.inv().quantity, Decimal("2"))

    def test_credit_limit(self):
        self._receive(10, 100)
        limited = Customer.objects.create(name="Tight", code="C2", credit_limit=200)
        so = self._so(2, customer=limited)
        r = self.api.post(f"/api/sales/orders/{so['id']}/confirm/")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Credit limit", r.data["detail"])

    def test_payments_and_cancellation(self):
        self._receive(10, 100)
        so = self.api.post(f"/api/sales/orders/{self._so(2)['id']}/confirm/").data
        over = self.api.post("/api/payments/received/", {"sales_order": so["id"], "amount": "999",
                             "payment_method": "CASH", "payment_date": str(date.today())}, format="json")
        self.assertEqual(over.status_code, 400)
        pay = self.api.post("/api/payments/received/", {"sales_order": so["id"], "amount": "100",
                            "payment_method": "ESEWA", "payment_date": str(date.today())}, format="json")
        self.assertEqual(pay.status_code, 201, pay.data)
        detail = self.api.get(f"/api/sales/orders/{so['id']}/").data
        self.assertEqual(detail["payment_status"], "PARTIAL")
        self.assertEqual(self.api.post(f"/api/sales/orders/{so['id']}/cancel/").status_code, 400)
        self.api.post(f"/api/payments/received/{pay.data['id']}/void/")
        r = self.api.post(f"/api/sales/orders/{so['id']}/cancel/", {"reason": "Customer changed mind"}, format="json")
        self.assertEqual(r.data["status"], "CANCELLED")
        self.assertEqual(self.inv().quantity, Decimal("10"))
        self.assertTrue(StockMovement.objects.filter(movement_type="SALE_RETURN").exists())

    def test_transfer_and_adjustment(self):
        self._receive(10, 100)
        r = self.api.post("/api/inventory/transfers/", {"product": self.product.id, "from_warehouse": self.wh.id,
                          "to_warehouse": self.wh2.id, "quantity": 4}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self.inv(self.wh2).quantity, Decimal("4"))
        r = self.api.post("/api/inventory/adjustments/", {"product": self.product.id, "warehouse": self.wh.id,
                          "counted_quantity": 5, "reason": "DAMAGED"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Decimal(r.data["difference"]), Decimal("-1"))

    def test_low_stock_notification_and_reorder(self):
        self._receive(6, 100)
        with self.captureOnCommitCallbacks(execute=True):
            self.api.post(f"/api/sales/orders/{self._so(3)['id']}/confirm/")
        self.assertGreaterEqual(self.admin.notifications.filter(notification_type="LOW_STOCK").count(), 1)
        r = self.api.post("/api/inventory/stock/generate-reorder-pos/")
        self.assertEqual(r.data["created"], 1)

    def test_role_permissions(self):
        api = APIClient()
        api.force_authenticate(self.sales)
        self.assertEqual(api.get("/api/catalog/products/").status_code, 200)
        self.assertEqual(api.post("/api/catalog/categories/", {"name": "X"}, format="json").status_code, 403)
        self.assertEqual(api.get("/api/purchasing/orders/").status_code, 403)
        self.assertEqual(api.get("/api/auth/users/").status_code, 403)
        self.assertEqual(api.post("/api/customers/", {"name": "New", "code": "n1"}, format="json").status_code, 201)

    def test_reports_dashboard_ai(self):
        self._receive(10, 100)
        self.api.post(f"/api/sales/orders/{self._so(2)['id']}/confirm/")
        self.assertEqual(self.api.get("/api/dashboard/").status_code, 200)
        for r in self.api.get("/api/reports/").data:
            resp = self.api.get(f"/api/reports/{r['key']}/")
            self.assertEqual(resp.status_code, 200, r["key"])
        csv = self.api.get("/api/reports/sales/?export=csv")
        self.assertEqual(csv["Content-Type"], "text/csv")
        with self.settings(GROQ_API_KEY=""):
            r = self.api.post("/api/ai/chat/", {"question": "What should we reorder?"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("reorder", r.data["message"]["content"].lower())

    def test_audit_log_written(self):
        self.api.post("/api/customers/", {"name": "Audited", "code": "A1"}, format="json")
        logs = self.api.get("/api/audit-logs/?model_name=Customer").data["results"]
        self.assertEqual(logs[0]["action"], "CREATE")


class SeedCommandTest(TestCase):
    def test_seed_demo_short_history(self):
        from django.core.management import call_command

        call_command("seed_demo", "--days", "6", verbosity=0)
        self.assertEqual(Product.objects.count(), 40)
        self.assertTrue(Inventory.objects.filter(quantity__gt=0).exists())
        api = APIClient()
        r = api.post("/api/auth/login/", {"email": "admin@retailerp.com.np", "password": "Demo@12345"}, format="json")
        self.assertEqual(r.status_code, 200)
