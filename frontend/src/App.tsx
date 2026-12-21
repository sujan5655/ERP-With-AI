import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { setUser } from "./app/authSlice";
import { useAppDispatch, useAppSelector, useCan } from "./app/hooks";
import AppLayout from "./components/layout/AppLayout";
import { EmptyState, PageLoader } from "./components/ui";
import type { Module } from "./lib/types";
import LoginPage from "./pages/LoginPage";
import { useMeQuery } from "./services/api";

const Dashboard = lazy(() => import("./pages/DashboardPage"));
const Products = lazy(() => import("./pages/catalog/ProductsPage"));
const CategoriesBrands = lazy(() => import("./pages/catalog/CategoriesBrandsPage"));
const Locations = lazy(() => import("./pages/catalog/LocationsPage"));
const StockLevels = lazy(() => import("./pages/inventory/StockLevelsPage"));
const Movements = lazy(() => import("./pages/inventory/MovementsPage"));
const Transfers = lazy(() => import("./pages/inventory/TransfersPage"));
const Adjustments = lazy(() => import("./pages/inventory/AdjustmentsPage"));
const Reorder = lazy(() => import("./pages/inventory/ReorderPage"));
const Customers = lazy(() => import("./pages/partners/CustomersPage"));
const Suppliers = lazy(() => import("./pages/partners/SuppliersPage"));
const PurchaseOrders = lazy(() => import("./pages/purchasing/PurchaseOrdersPage"));
const PurchaseOrderForm = lazy(() => import("./pages/purchasing/PurchaseOrderFormPage"));
const PurchaseOrderDetail = lazy(() => import("./pages/purchasing/PurchaseOrderDetailPage"));
const SalesOrders = lazy(() => import("./pages/sales/SalesOrdersPage"));
const SalesOrderForm = lazy(() => import("./pages/sales/SalesOrderFormPage"));
const SalesOrderDetail = lazy(() => import("./pages/sales/SalesOrderDetailPage"));
const Payments = lazy(() => import("./pages/payments/PaymentsPage"));
const Reports = lazy(() => import("./pages/reports/ReportsPage"));
const Assistant = lazy(() => import("./pages/AssistantPage"));
const Users = lazy(() => import("./pages/admin/UsersPage"));
const Audit = lazy(() => import("./pages/admin/AuditLogPage"));
const SettingsPage = lazy(() => import("./pages/admin/SettingsPage"));
const Notifications = lazy(() => import("./pages/NotificationsPage"));

function RequireAuth({ children }: { children: ReactNode }) {
  const token = useAppSelector((s) => s.auth.access);
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();
  const location = useLocation();
  const { data, isError } = useMeQuery(undefined, { skip: !token });

  useEffect(() => {
    if (data) dispatch(setUser(data));
  }, [data, dispatch]);

  if (!token || isError) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!user) return <PageLoader />;
  return <>{children}</>;
}

function Guard({ module, children }: { module: Module; children: ReactNode }) {
  const can = useCan();
  if (!can.read(module))
    return <EmptyState title="No access">Your role doesn't include this area. Ask an administrator if you need it.</EmptyState>;
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

const g = (module: Module, el: ReactNode) => <Guard module={module}>{el}</Guard>;

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={g("dashboard", <Dashboard />)} />
          <Route path="products" element={g("catalog", <Products />)} />
          <Route path="products/categories" element={g("catalog", <CategoriesBrands />)} />
          <Route path="locations" element={g("warehouses", <Locations />)} />
          <Route path="inventory" element={g("inventory", <StockLevels />)} />
          <Route path="inventory/movements" element={g("inventory", <Movements />)} />
          <Route path="inventory/transfers" element={g("inventory", <Transfers />)} />
          <Route path="inventory/adjustments" element={g("inventory", <Adjustments />)} />
          <Route path="inventory/reorder" element={g("inventory", <Reorder />)} />
          <Route path="customers" element={g("customers", <Customers />)} />
          <Route path="suppliers" element={g("suppliers", <Suppliers />)} />
          <Route path="purchasing" element={g("purchasing", <PurchaseOrders />)} />
          <Route path="purchasing/new" element={g("purchasing", <PurchaseOrderForm />)} />
          <Route path="purchasing/:id" element={g("purchasing", <PurchaseOrderDetail />)} />
          <Route path="purchasing/:id/edit" element={g("purchasing", <PurchaseOrderForm />)} />
          <Route path="sales" element={g("sales", <SalesOrders />)} />
          <Route path="sales/new" element={g("sales", <SalesOrderForm />)} />
          <Route path="sales/:id" element={g("sales", <SalesOrderDetail />)} />
          <Route path="sales/:id/edit" element={g("sales", <SalesOrderForm />)} />
          <Route path="payments" element={g("payments", <Payments />)} />
          <Route path="reports" element={g("reports", <Reports />)} />
          <Route path="assistant" element={g("ai", <Assistant />)} />
          <Route path="users" element={g("users", <Users />)} />
          <Route path="audit" element={g("audit", <Audit />)} />
          <Route path="settings" element={g("settings", <SettingsPage />)} />
          <Route path="notifications" element={<Suspense fallback={<PageLoader />}><Notifications /></Suspense>} />
          <Route path="*" element={<EmptyState title="Page not found">Check the address or use the menu.</EmptyState>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
