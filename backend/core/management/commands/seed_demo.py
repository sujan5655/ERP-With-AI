"""
Load a realistic demo dataset: a Nepali consumer-electronics retailer with three
branches, four warehouses, ~40 products and ~4 months of trading history.

    python manage.py seed_demo            # only if the database is empty
    python manage.py seed_demo --reset    # wipe business data first
"""

import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import Account
from ai_assistant.models import AIConversation
from audit_logs.models import AuditLog
from companies.models import Branch, Company
from core.models import DocumentSequence
from customers.models import Customer
from inventory.models import Inventory, StockAdjustment, StockMovement, StockTransfer
from inventory.services import adjust_stock, transfer_stock
from notifications.models import Notification
from notifications.tasks import scan_low_stock, scan_overdue_invoices
from payments.models import Payment, PaymentMethod, SupplierPayment
from payments.services import record_customer_payment, record_supplier_payment
from products.models import Brand, Category, Product
from purchasing.models import PurchaseOrder, PurchaseOrderItem
from purchasing.services import confirm_purchase_order, receive_purchase_order
from sales.models import SalesOrder, SalesOrderItem
from sales.services import confirm_sales_order
from suppliers.models import Supplier
from warehouses.models import Warehouse

DEMO_PASSWORD = "Demo@12345"
DAYS = 120

BRANCHES = [
    ("KTM", "Kathmandu – New Road", "New Road, Kathmandu 44600", "01-4221100"),
    ("PKR", "Pokhara – Lakeside", "Lakeside Road, Pokhara 33700", "061-465500"),
    ("BLB", "Belbari – Morang", "Main Road, Belbari, Morang 56600", "021-545210"),
]
WAREHOUSES = [
    ("KTM", "WH-KTM-01", "Kathmandu Central Warehouse", "Teku Industrial Area, Kathmandu", "Bikash Shrestha", 20000),
    ("KTM", "WH-KTM-02", "New Road Showroom Store", "New Road, Kathmandu", "Sita Maharjan", 2500),
    ("PKR", "WH-PKR-01", "Pokhara Warehouse", "Prithvi Chowk, Pokhara", "Ramesh Gurung", 6000),
    ("BLB", "WH-BLB-01", "Belbari Warehouse", "Belbari-3, Morang", "Anil Rai", 5000),
]
CATEGORIES = {
    "Smartphones": "Mobile phones and smartphones",
    "Laptops": "Notebooks and ultrabooks",
    "Televisions": "LED, QLED and smart TVs",
    "Home Appliances": "Refrigerators, washing machines and kitchen appliances",
    "Audio": "Headphones, earbuds and speakers",
    "Accessories": "Chargers, cables, power banks and storage",
}
BRANDS = ["Samsung", "Apple", "Xiaomi", "Realme", "Lenovo", "HP", "Dell", "LG", "Sony", "JBL", "Anker", "CG", "Baltra"]
SUPPLIERS = [
    ("SUP-EVR", "Everest Mobile Distributors", "Prakash Adhikari", "Putalisadak, Kathmandu", 30),
    ("SUP-HTT", "Himal Tech Trading", "Nabin Karki", "Tripureshwor, Kathmandu", 45),
    ("SUP-KEW", "Kathmandu Electronics Wholesale", "Sunita Joshi", "Balaju Industrial Area, Kathmandu", 30),
    ("SUP-LAS", "Lumbini Appliances Supply", "Hari Bhandari", "Butwal-11, Rupandehi", 60),
    ("SUP-GHI", "Gadget Hub Imports", "Rohit Shah", "Biratnagar-4, Morang", 15),
]
# name, sku, category, brand, supplier, cost, price, reorder, unit
PRODUCTS = [
    ("Samsung Galaxy S26 256GB", "SM-S26-256", "Smartphones", "Samsung", "SUP-EVR", 128000, 149999, 6),
    ("Samsung Galaxy A57 128GB", "SM-A57-128", "Smartphones", "Samsung", "SUP-EVR", 46500, 54999, 10),
    ("Samsung Galaxy A17 128GB", "SM-A17-128", "Smartphones", "Samsung", "SUP-EVR", 21800, 25999, 15),
    ("iPhone 17 Pro Max 256GB", "AP-IP17PM-256", "Smartphones", "Apple", "SUP-GHI", 205000, 239900, 4),
    ("iPhone 17 128GB", "AP-IP17-128", "Smartphones", "Apple", "SUP-GHI", 128000, 149900, 5),
    ("Redmi Note 15 Pro", "XI-RN15P", "Smartphones", "Xiaomi", "SUP-EVR", 34500, 41999, 12),
    ("Redmi 15C", "XI-R15C", "Smartphones", "Xiaomi", "SUP-EVR", 14200, 17499, 20),
    ("Realme 15 Pro 5G", "RM-15P-5G", "Smartphones", "Realme", "SUP-EVR", 39000, 46999, 8),
    ("Lenovo IdeaPad Slim 5 (Ryzen 7)", "LN-IPS5-R7", "Laptops", "Lenovo", "SUP-HTT", 98000, 116500, 5),
    ("Lenovo LOQ 15 RTX 4050", "LN-LOQ15-4050", "Laptops", "Lenovo", "SUP-HTT", 128000, 152000, 4),
    ("HP Victus 15 i5", "HP-VIC15-I5", "Laptops", "HP", "SUP-HTT", 104000, 124900, 4),
    ("HP 250 G10 i3", "HP-250G10-I3", "Laptops", "HP", "SUP-HTT", 58000, 69900, 6),
    ("Dell Inspiron 14 i5", "DL-INS14-I5", "Laptops", "Dell", "SUP-HTT", 92000, 109000, 4),
    ("MacBook Air M4 13\"", "AP-MBA-M4-13", "Laptops", "Apple", "SUP-GHI", 165000, 194900, 3),
    ("Samsung 55\" Crystal UHD 4K", "SM-TV55-CU", "Televisions", "Samsung", "SUP-KEW", 72000, 86900, 4),
    ("LG 43\" UHD Smart TV", "LG-TV43-UR", "Televisions", "LG", "SUP-KEW", 46000, 55900, 5),
    ("Sony Bravia 65\" 4K Google TV", "SN-TV65-X75", "Televisions", "Sony", "SUP-KEW", 145000, 172000, 2),
    ("CG 32\" HD Smart LED", "CG-TV32-HD", "Televisions", "CG", "SUP-LAS", 17500, 22490, 8),
    ("Xiaomi TV A Pro 50\"", "XI-TVA50", "Televisions", "Xiaomi", "SUP-KEW", 48000, 57999, 4),
    ("LG 260L Double Door Refrigerator", "LG-RF260-DD", "Home Appliances", "LG", "SUP-LAS", 52000, 63900, 3),
    ("Samsung 7kg Front Load Washer", "SM-WW70-FL", "Home Appliances", "Samsung", "SUP-LAS", 58000, 69900, 3),
    ("CG 190L Single Door Refrigerator", "CG-RF190-SD", "Home Appliances", "CG", "SUP-LAS", 26500, 32990, 5),
    ("Baltra Mixer Grinder 750W", "BT-MG750", "Home Appliances", "Baltra", "SUP-LAS", 3900, 5490, 15),
    ("Baltra Electric Kettle 1.8L", "BT-EK18", "Home Appliances", "Baltra", "SUP-LAS", 1450, 2190, 25),
    ("CG Microwave Oven 20L", "CG-MW20", "Home Appliances", "CG", "SUP-LAS", 9800, 12990, 6),
    ("LG 1.5 Ton Inverter AC", "LG-AC15-INV", "Home Appliances", "LG", "SUP-LAS", 78000, 94500, 3),
    ("Sony WH-1000XM6 Headphones", "SN-WH1000XM6", "Audio", "Sony", "SUP-GHI", 42000, 52990, 4),
    ("JBL Flip 7 Speaker", "JB-FLIP7", "Audio", "JBL", "SUP-GHI", 13500, 17999, 8),
    ("JBL Tune 520BT", "JB-T520BT", "Audio", "JBL", "SUP-GHI", 4900, 6999, 15),
    ("Samsung Galaxy Buds3 FE", "SM-BUDS3FE", "Audio", "Samsung", "SUP-EVR", 11200, 14499, 10),
    ("Apple AirPods Pro 3", "AP-APP3", "Audio", "Apple", "SUP-GHI", 31000, 37900, 5),
    ("Redmi Buds 6 Lite", "XI-BUDS6L", "Audio", "Xiaomi", "SUP-EVR", 1900, 2999, 30),
    ("Anker 20W USB-C Charger", "AK-PD20", "Accessories", "Anker", "SUP-GHI", 1350, 2199, 40),
    ("Anker PowerCore 20000mAh", "AK-PC20K", "Accessories", "Anker", "SUP-GHI", 3700, 5499, 20),
    ("Samsung 25W Super Fast Charger", "SM-TA25W", "Accessories", "Samsung", "SUP-EVR", 1600, 2499, 30),
    ("Samsung 128GB EVO microSD", "SM-EVO128", "Accessories", "Samsung", "SUP-EVR", 1450, 2199, 30),
    ("USB-C to USB-C Cable 1m", "AK-CC1M", "Accessories", "Anker", "SUP-GHI", 450, 899, 50),
    ("HP X200 Wireless Mouse", "HP-X200", "Accessories", "HP", "SUP-HTT", 750, 1290, 25),
    ("Lenovo Laptop Backpack B210", "LN-B210", "Accessories", "Lenovo", "SUP-HTT", 1600, 2690, 15),
    ("Tempered Glass Screen Guard", "GEN-TG01", "Accessories", "Anker", "SUP-GHI", 120, 499, 80),
]
FIRST = ["Aarav", "Sujan", "Bishal", "Pratiksha", "Sabina", "Rojan", "Anisha", "Kiran", "Suman", "Asmita",
         "Nirajan", "Prakriti", "Dipesh", "Manisha", "Rabin", "Sarita", "Bibek", "Puja", "Sandeep", "Kritika"]
LAST = ["Shrestha", "Tamang", "Gurung", "Thapa", "Rai", "Karki", "Adhikari", "Maharjan", "Chaudhary", "Poudel",
        "Bhattarai", "Limbu", "Magar", "Khadka", "Basnet"]
CORPORATE = [
    ("Himalayan Bank IT Dept.", "CORPORATE", 1500000, 30), ("Nepal Tourism Hotels Pvt. Ltd.", "CORPORATE", 1200000, 30),
    ("Everest Engineering College", "CORPORATE", 800000, 45), ("Pokhara Lakeside Resort", "CORPORATE", 600000, 30),
    ("Mobile Zone Dharan", "WHOLESALE", 900000, 15), ("Digital Point Butwal", "WHOLESALE", 700000, 15),
    ("Smart Gadgets Itahari", "WHOLESALE", 500000, 15), ("Shree Ganesh Electronics", "WHOLESALE", 400000, 21),
]
USERS = [
    ("admin@retailerp.com.np", "Sujan", "Chaudhary", "SUPER_ADMIN", None, None, "Managing Director"),
    ("manager.ktm@retailerp.com.np", "Rajesh", "Shrestha", "BRANCH_MANAGER", "KTM", None, "Branch Manager"),
    ("manager.pkr@retailerp.com.np", "Anju", "Gurung", "BRANCH_MANAGER", "PKR", None, "Branch Manager"),
    ("warehouse@retailerp.com.np", "Bikash", "Shrestha", "WAREHOUSE_MANAGER", "KTM", "WH-KTM-01", "Warehouse In-charge"),
    ("sales@retailerp.com.np", "Pooja", "Thapa", "SALES_STAFF", "KTM", "WH-KTM-02", "Sales Executive"),
    ("sales.pkr@retailerp.com.np", "Sagar", "Poudel", "SALES_STAFF", "PKR", "WH-PKR-01", "Sales Executive"),
    ("accounts@retailerp.com.np", "Laxmi", "Adhikari", "ACCOUNTANT", None, None, "Finance Officer"),
]


class Command(BaseCommand):
    help = "Load realistic demo data (company, catalog, stock and ~4 months of transactions)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing business data first.")
        parser.add_argument("--days", type=int, default=DAYS)

    def handle(self, *args, **opts):
        if opts["reset"]:
            self.reset()
        elif Product.objects.exists():
            raise CommandError("Data already exists. Use --reset to wipe and reload the demo data.")
        self.rng = random.Random(42)
        self.today = timezone.localdate()
        self.start = self.today - timedelta(days=opts["days"])
        with transaction.atomic():
            self.master_data()
            self.history(opts["days"])
            self.audit_history()
        scan_low_stock()
        scan_overdue_invoices()
        self.stdout.write(self.style.SUCCESS(
            f"Demo data loaded: {Product.objects.count()} products, {SalesOrder.objects.count()} sales orders, "
            f"{PurchaseOrder.objects.count()} purchase orders.\n"
            f"Sign in as admin@retailerp.com.np / {DEMO_PASSWORD} (other demo users share the same password)."
        ))

    # ------------------------------------------------------------------
    def reset(self):
        for model in [Notification, AIConversation, Payment, SupplierPayment, SalesOrderItem, SalesOrder,
                      PurchaseOrderItem, PurchaseOrder, StockTransfer, StockAdjustment, StockMovement, Inventory,
                      Product, Brand, Category, Customer, Supplier, AuditLog, DocumentSequence]:
            model.objects.all().delete()
        Account.objects.filter(email__endswith="@retailerp.com.np").delete()
        Account.objects.update(branch=None, warehouse=None)
        Warehouse.objects.all().delete()
        Branch.objects.all().delete()
        self.stdout.write("Existing business data removed.")

    def master_data(self):
        company = Company.current()
        for key, value in dict(
            name="Sagarmatha Electronics", code="SGE", legal_name="Sagarmatha Electronics Pvt. Ltd.",
            pan_number="609876543", email="info@sagarmathaelectronics.com.np", phone="01-4221100",
            address="New Road, Kathmandu-22, Nepal", currency="NPR", default_tax_rate=Decimal("13"),
        ).items():
            setattr(company, key, value)
        company.save()

        self.branches = {
            code: Branch.objects.create(company=company, code=code, name=name, address=addr, phone=phone,
                                        email=f"{code.lower()}@sagarmathaelectronics.com.np")
            for code, name, addr, phone in BRANCHES
        }
        self.warehouses = {
            code: Warehouse.objects.create(branch=self.branches[b], code=code, name=name, address=addr,
                                           manager_name=mgr, capacity=cap)
            for b, code, name, addr, mgr, cap in WAREHOUSES
        }
        cats = {n: Category.objects.create(name=n, description=d) for n, d in CATEGORIES.items()}
        brands = {n: Brand.objects.create(name=n) for n in BRANDS}
        self.suppliers = {
            code: Supplier.objects.create(code=code, name=name, contact_person=person, address=addr,
                                          payment_terms_days=terms, phone=f"98{self.rng.randint(41000000, 69999999)}",
                                          email=f"orders@{name.split()[0].lower()}.com.np",
                                          tax_number=str(self.rng.randint(300000000, 699999999)))
            for code, name, person, addr, terms in SUPPLIERS
        }
        self.products = []
        for name, sku, cat, brand, sup, cost, price, reorder in PRODUCTS:
            self.products.append(Product.objects.create(
                name=name, sku=sku, category=cats[cat], brand=brands[brand], preferred_supplier=self.suppliers[sup],
                cost_price=Decimal(cost), selling_price=Decimal(price), tax_rate=Decimal("13"),
                reorder_level=reorder, barcode=f"89{self.rng.randint(10**10, 10**11 - 1)}",
            ))

        self.customers = [Customer.objects.create(code="CUST-0001", name="Walk-in Customer", customer_type="RETAIL")]
        for i, (name, ctype, limit, terms) in enumerate(CORPORATE, start=2):
            self.customers.append(Customer.objects.create(
                code=f"CUST-{i:04d}", name=name, customer_type=ctype, credit_limit=Decimal(limit),
                payment_terms_days=terms, phone=f"98{self.rng.randint(41000000, 69999999)}",
                tax_number=str(self.rng.randint(300000000, 699999999)),
            ))
        for i in range(len(self.customers) + 1, len(self.customers) + 23):
            first, last = self.rng.choice(FIRST), self.rng.choice(LAST)
            self.customers.append(Customer.objects.create(
                code=f"CUST-{i:04d}", name=f"{first} {last}", customer_type="RETAIL",
                phone=f"98{self.rng.randint(41000000, 69999999)}", email=f"{first.lower()}.{last.lower()}@gmail.com",
            ))

        for email, first, last, role, branch, wh, title in USERS:
            user = Account.objects.filter(email=email).first() or Account(email=email)
            user.first_name, user.last_name, user.role, user.job_title = first, last, role, title
            user.company = company
            user.branch = self.branches.get(branch)
            user.warehouse = self.warehouses.get(wh)
            user.is_staff = role == "SUPER_ADMIN"
            user.is_superuser = role == "SUPER_ADMIN"
            user.set_password(DEMO_PASSWORD)
            user.save()
        self.admin = Account.objects.get(email=USERS[0][0])
        self.staff = list(Account.objects.filter(email__endswith="@retailerp.com.np"))

    def audit_history(self):
        """Back-fill the audit log so the demo shows who did what."""
        A = AuditLog.Action
        logs = []
        for o in SalesOrder.objects.filter(status="CONFIRMED").select_related("created_by").order_by("id"):
            logs.append(AuditLog(user=o.created_by, action=A.STATUS, model_name="SalesOrder", object_id=str(o.pk),
                                 description=f"Issued invoice {o.invoice_number}", new_values={"status": "CONFIRMED"},
                                 ip_address="10.0.1.%d" % self.rng.randint(10, 60), created_at=o.confirmed_at))
        for o in PurchaseOrder.objects.exclude(confirmed_at=None).order_by("id"):
            logs.append(AuditLog(user=self.admin, action=A.STATUS, model_name="PurchaseOrder", object_id=str(o.pk),
                                 description=f"Confirmed purchase order {o.order_number}", new_values={"status": "CONFIRMED"},
                                 ip_address="10.0.1.5", created_at=o.confirmed_at))
            if o.received_at:
                logs.append(AuditLog(user=self.admin, action=A.STATUS, model_name="PurchaseOrder", object_id=str(o.pk),
                                     description=f"Received goods for purchase order {o.order_number}",
                                     new_values={"status": "RECEIVED"}, ip_address="10.0.1.5", created_at=o.received_at))
        for t in StockTransfer.objects.select_related("product", "from_warehouse", "to_warehouse"):
            logs.append(AuditLog(user=self.admin, action=A.CREATE, model_name="StockTransfer", object_id=str(t.pk),
                                 description=f"{t.transfer_number}: {t.quantity:g} × {t.product.name} "
                                             f"{t.from_warehouse.name} → {t.to_warehouse.name}",
                                 ip_address="10.0.1.5", created_at=t.created_at))
        for day in range(0, (self.today - self.start).days, 1):
            for user in self.rng.sample(self.staff, 3):
                when = self._at(self.start + timedelta(days=day), 9)
                logs.append(AuditLog(user=user, action=A.LOGIN, model_name="Account", object_id=str(user.pk),
                                     description=f"{user.email} signed in", ip_address="10.0.1.%d" % self.rng.randint(10, 60),
                                     created_at=when))
        wanted = [log.created_at for log in logs]
        AuditLog.objects.bulk_create(logs)  # auto_now_add overwrites created_at, so restore it below
        stamps = {}
        for log, when in zip(logs, wanted):
            log.created_at = when
            stamps.setdefault(when, []).append(log.pk)
        for when, ids in stamps.items():
            AuditLog.objects.filter(pk__in=ids).update(created_at=when)

    # ------------------------------------------------------------------
    def _at(self, day, hour):
        return timezone.make_aware(datetime.combine(day, time(hour, self.rng.randint(0, 59))))

    def _backdate(self, model, pk, when, **extra):
        stamp = timezone.make_aware(datetime.combine(when, time.min)) + timedelta(
            hours=self.rng.randint(10, 18), minutes=self.rng.randint(0, 59))
        model.objects.filter(pk=pk).update(created_at=stamp, **extra)

    def _backdate_movements(self, reference, when):
        for pk in StockMovement.objects.filter(reference=reference).values_list("pk", flat=True):
            self._backdate(StockMovement, pk, when)

    def history(self, days):
        whs = self.warehouses
        sell_from = [whs["WH-KTM-02"], whs["WH-KTM-01"], whs["WH-PKR-01"], whs["WH-BLB-01"]]
        weights = [0.38, 0.17, 0.27, 0.18]

        # Opening stock 4 months ago.
        for n, product in enumerate(self.products):
            for wh in whs.values():
                base = product.reorder_level * self.rng.choice([1, 1, 2])
                if wh.code == "WH-KTM-01":
                    base = int(base * 1.5)
                adj = adjust_stock(product=product, warehouse=wh, counted_quantity=base, reason="OPENING",
                                   unit_cost=product.cost_price, user=self.admin, note="Opening balance")
                self._backdate(StockAdjustment, adj.pk, self.start)
                self._backdate_movements(adj.adjustment_number, self.start)
                Inventory.objects.filter(product=product, warehouse=wh).update(
                    bin_location=f"{'ABCDEF'[n % 6]}-{n // 6 + 1:02d}-{self.rng.randint(1, 4)}")

        for offset in range(days + 1):
            day = self.start + timedelta(days=offset)
            weekday_factor = 1.4 if day.weekday() in (4, 5) else 1.0  # Fri/Sat busier
            # Restock every ~10 days per warehouse from preferred suppliers.
            if offset % 7 == 3:
                for wh in [whs["WH-KTM-01"], whs["WH-PKR-01"], whs["WH-BLB-01"]]:  # showroom is fed by transfers
                    self._restock(wh, day, receive=offset < days - 5)
            if offset % 4 == 1 and offset < days - 1:
                self._transfer(whs["WH-KTM-01"], whs["WH-KTM-02"], day)
            growth = 0.8 + 0.4 * offset / days  # business grew over the period
            for _ in range(int(self.rng.randint(6, 13) * weekday_factor * growth)):
                wh = self.rng.choices(sell_from, weights)[0]
                self._sale(wh, day, draft=(offset >= days - 1 and self.rng.random() < 0.3))
            if offset % 30 == 15:
                self._shrinkage(day)

        # A couple of open/expected purchase orders for the dashboard.
        self._restock(whs["WH-KTM-01"], self.today - timedelta(days=2), receive=False, max_lines=4)

    def _restock(self, wh, day, receive=True, max_lines=8):
        by_supplier = {}
        for product in self.products:
            inv = Inventory.objects.get(product=product, warehouse=wh)
            if inv.quantity <= product.reorder_level * 1.5:
                by_supplier.setdefault(product.preferred_supplier, []).append((product, inv))
        for supplier, lines in by_supplier.items():
            po = PurchaseOrder.objects.create(
                order_number=DocumentSequence.next_number("PO"), supplier=supplier, warehouse=wh,
                order_date=day, expected_date=day + timedelta(days=self.rng.randint(3, 8)),
                created_by=self.admin, supplier_reference=f"BILL-{self.rng.randint(1000, 9999)}",
            )
            for product, inv in lines[:max_lines]:
                target = 3 if wh.code == "WH-KTM-01" else 2.2  # central also feeds the showroom
                qty = max(int(product.reorder_level * target) - int(inv.quantity), product.reorder_level)
                drift = Decimal(str(self.rng.uniform(0.97, 1.03)))
                PurchaseOrderItem.objects.create(purchase_order=po, product=product, quantity=qty,
                                                 unit_cost=(product.cost_price * drift).quantize(Decimal("1")),
                                                 tax_rate=product.tax_rate)
            po.recalculate_totals()
            confirm_purchase_order(po.pk, user=self.admin)
            self._backdate(PurchaseOrder, po.pk, day, confirmed_at=self._at(day, 15))
            if not receive:
                continue
            receive_day = min(po.expected_date, self.today)
            receive_purchase_order(po.pk, user=self.admin)
            self._backdate_movements(po.order_number, receive_day)
            PurchaseOrder.objects.filter(pk=po.pk, received_at__isnull=False).update(received_at=self._at(receive_day, 11))
            po.refresh_from_db()
            # Pay suppliers within terms; leave the most recent bills open.
            if (self.today - day).days > supplier.payment_terms_days:
                payment = record_supplier_payment(purchase_order=po, amount=po.grand_total,
                                                  payment_method=PaymentMethod.BANK_TRANSFER,
                                                  payment_date=day + timedelta(days=supplier.payment_terms_days - 2),
                                                  reference=f"NEFT{self.rng.randint(100000, 999999)}", user=self.admin)
                self._backdate(SupplierPayment, payment.pk, payment.payment_date)
            elif (self.today - day).days > 12 and self.rng.random() < 0.5:
                payment = record_supplier_payment(purchase_order=po, amount=(po.grand_total / 2).quantize(Decimal("1")),
                                                  payment_method=PaymentMethod.CHEQUE, payment_date=day + timedelta(days=7),
                                                  reference=f"CHQ{self.rng.randint(10000, 99999)}", user=self.admin)
                self._backdate(SupplierPayment, payment.pk, payment.payment_date)

    def _transfer(self, src, dst, day):
        """Replenish the showroom from the central warehouse for every item at or below reorder level."""
        for product in self.products:
            shelf = Inventory.objects.get(product=product, warehouse=dst)
            if shelf.quantity > product.reorder_level:
                continue
            central = Inventory.objects.get(product=product, warehouse=src)
            qty = min(int(central.quantity) // 2, product.reorder_level * 2 - int(shelf.quantity))
            if qty > 0:
                t = transfer_stock(product=product, from_warehouse=src, to_warehouse=dst, quantity=qty,
                                   user=self.admin, note="Showroom replenishment")
                self._backdate(StockTransfer, t.pk, day)
                self._backdate_movements(t.transfer_number, day)

    def _shrinkage(self, day):
        wh = self.warehouses["WH-KTM-02"]
        product = self.rng.choice([p for p in self.products if p.category.name == "Accessories"])
        inv = Inventory.objects.get(product=product, warehouse=wh)
        if inv.quantity > 2:
            adj = adjust_stock(product=product, warehouse=wh, counted_quantity=inv.quantity - 1, reason="DAMAGED",
                               user=self.admin, note="Damaged in display")
            self._backdate(StockAdjustment, adj.pk, day)
            self._backdate_movements(adj.adjustment_number, day)

    def _sale(self, wh, day, draft=False):
        retail = self.rng.random() < 0.8
        customer = (self.customers[0] if self.rng.random() < 0.45 else self.rng.choice(self.customers[9:])) if retail \
            else self.rng.choice(self.customers[1:9])
        n_lines = self.rng.randint(1, 3) if retail else self.rng.randint(2, 5)
        stock = {i.product_id: i.quantity for i in Inventory.objects.filter(warehouse=wh, quantity__gt=0)}
        candidates = [p for p in self.products if stock.get(p.id, 0) > 0]
        if not candidates:
            return
        # cheaper items sell more often
        weights = [1 / (float(p.selling_price) ** 0.45) for p in candidates]
        chosen = []
        for p in self.rng.choices(candidates, weights, k=n_lines):
            if p not in chosen:
                chosen.append(p)
        sales_rep = self.rng.choice([u for u in self.staff if u.role in ("SALES_STAFF", "BRANCH_MANAGER")])
        order = SalesOrder.objects.create(
            order_number=DocumentSequence.next_number("SO"), customer=customer, warehouse=wh, order_date=day,
            created_by=sales_rep,
        )
        for p in chosen:
            max_qty = int(stock[p.id])
            qty = 1 if retail else self.rng.randint(2, 6)
            qty = max(1, min(qty, max_qty))
            discount = Decimal(self.rng.choice([0, 0, 0, 2, 5])) if retail else Decimal(self.rng.choice([5, 7, 10]))
            SalesOrderItem.objects.create(sales_order=order, product=p, quantity=qty, unit_price=p.selling_price,
                                          discount_percent=discount, tax_rate=p.tax_rate, unit_cost=p.cost_price)
        order.recalculate_totals()
        self._backdate(SalesOrder, order.pk, day)
        if draft:
            return
        try:
            confirm_sales_order(order.pk, user=sales_rep)
        except Exception:
            order.delete()
            return
        order.refresh_from_db()
        self._backdate(SalesOrder, order.pk, day)
        SalesOrder.objects.filter(pk=order.pk).update(confirmed_at=self._at(day, self.rng.randint(10, 19)))
        self._backdate_movements(order.order_number, day)

        age = (self.today - day).days
        if customer.customer_type == "RETAIL":
            method = self.rng.choice([PaymentMethod.CASH, PaymentMethod.CASH, PaymentMethod.ESEWA,
                                      PaymentMethod.FONEPAY, PaymentMethod.CARD, PaymentMethod.KHALTI])
            self._pay(order, order.grand_total, method, day)
        else:
            # Credit customers: older invoices mostly settled, some partially, recent ones open.
            roll = self.rng.random()
            if age > customer.payment_terms_days + 5 and roll < 0.88:
                self._pay(order, order.grand_total, PaymentMethod.BANK_TRANSFER, day + timedelta(days=customer.payment_terms_days))
            elif age > 10 and roll < 0.5:
                self._pay(order, (order.grand_total * Decimal("0.5")).quantize(Decimal("1")), PaymentMethod.CHEQUE,
                          day + timedelta(days=7))

    def _pay(self, order, amount, method, when):
        when = min(when, self.today)
        payment = record_customer_payment(
            sales_order=order, amount=amount, payment_method=method, payment_date=when,
            reference="" if method == PaymentMethod.CASH else f"TXN{self.rng.randint(10**7, 10**8 - 1)}",
            user=self.admin,
        )
        self._backdate(Payment, payment.pk, when)
