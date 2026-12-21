import {
  ArrowLeftRight,
  Bell,
  Boxes,
  Building2,
  ChartColumn,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  RefreshCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tags,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { loggedOut } from "../../app/authSlice";
import { useAppDispatch, useAppSelector, useCan } from "../../app/hooks";
import { cn } from "../../lib/cn";
import { setCurrency, timeAgo } from "../../lib/format";
import type { Module } from "../../lib/types";
import { api, useCreateMutation, useGetQuery, useListQuery } from "../../services/api";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  module: Module;
  end?: boolean;
}

const NAV: { section: string; items: NavItem[] }[] = [
  { section: "", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, module: "dashboard", end: true }] },
  {
    section: "Sales",
    items: [
      { to: "/sales", label: "Sales & invoices", icon: Receipt, module: "sales" },
      { to: "/customers", label: "Customers", icon: Users, module: "customers" },
      { to: "/payments", label: "Payments", icon: Wallet, module: "payments" },
    ],
  },
  {
    section: "Purchasing",
    items: [
      { to: "/purchasing", label: "Purchase orders", icon: ShoppingCart, module: "purchasing" },
      { to: "/suppliers", label: "Suppliers", icon: Truck, module: "suppliers" },
    ],
  },
  {
    section: "Inventory",
    items: [
      { to: "/inventory", label: "Stock levels", icon: Boxes, module: "inventory", end: true },
      { to: "/inventory/reorder", label: "Reorder planner", icon: RefreshCcw, module: "inventory" },
      { to: "/inventory/transfers", label: "Transfers", icon: ArrowLeftRight, module: "inventory" },
      { to: "/inventory/adjustments", label: "Adjustments", icon: ClipboardList, module: "inventory" },
      { to: "/inventory/movements", label: "Stock ledger", icon: History, module: "inventory" },
    ],
  },
  {
    section: "Catalog",
    items: [
      { to: "/products", label: "Products", icon: Package, module: "catalog", end: true },
      { to: "/products/categories", label: "Categories & brands", icon: Tags, module: "catalog" },
      { to: "/locations", label: "Branches & warehouses", icon: Building2, module: "warehouses" },
    ],
  },
  {
    section: "Insights",
    items: [
      { to: "/reports", label: "Reports", icon: ChartColumn, module: "reports" },
      { to: "/assistant", label: "AI assistant", icon: Sparkles, module: "ai" },
    ],
  },
  {
    section: "Administration",
    items: [
      { to: "/users", label: "Users & roles", icon: UserCog, module: "users" },
      { to: "/audit", label: "Audit log", icon: ShieldCheck, module: "audit" },
      { to: "/settings", label: "Settings", icon: Settings, module: "settings" },
    ],
  },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const can = useCan();
  const { data: company } = useGetQuery({ path: "company/profile/" });
  useEffect(() => {
    if (company?.currency) setCurrency(company.currency as string);
  }, [company]);
  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-300">
      <Link to="/" className="flex h-14 items-center gap-2.5 border-b border-white/5 px-4" onClick={onNavigate}>
        <div className="flex size-8 items-center justify-center rounded-md bg-brand-500 text-sm font-bold text-white">
          {(company?.name as string | undefined)?.[0] ?? "R"}
        </div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold text-white">{(company?.name as string) ?? "Retail ERP"}</div>
          <div className="text-[11px] text-zinc-500">Retail ERP</div>
        </div>
      </Link>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map(({ section, items }) => {
          const visible = items.filter((i) => can.read(i.module));
          if (!visible.length) return null;
          return (
            <div key={section || "main"} className="mb-3">
              {section && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">{section}</div>
              )}
              {visible.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                      isActive ? "bg-white/10 font-medium text-white" : "hover:bg-white/5 hover:text-white",
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0 opacity-80" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
    </div>
  );
}

function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: count } = useGetQuery({ path: "notifications/unread-count/" }, { pollingInterval: 60000 });
  const { data } = useListQuery({ path: "notifications/", params: { page_size: 8 } }, { skip: !open });
  const [post] = useCreateMutation();
  const unread = (count?.unread as number) ?? 0;

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-md p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
        aria-label="Notifications"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-zinc-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2.5">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && (
              <button className="text-xs text-brand-700 hover:underline" onClick={() => post({ path: "notifications/read-all/", body: {} })}>
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-zinc-100 overflow-y-auto">
            {data?.results.length === 0 && <li className="px-4 py-6 text-center text-sm text-zinc-500">You're all caught up.</li>}
            {data?.results.map((n) => (
              <li key={n.id as number}>
                <button
                  className={cn("block w-full px-4 py-2.5 text-left hover:bg-zinc-50", !n.is_read && "bg-brand-50/40")}
                  onClick={() => {
                    if (!n.is_read) post({ path: `notifications/${n.id}/read/`, body: {} });
                    setOpen(false);
                    if (n.link) navigate(n.link as string);
                  }}
                >
                  <div className="flex items-start gap-2">
                    {!n.is_read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900">{n.title as string}</p>
                      <p className="line-clamp-2 text-xs text-zinc-500">{n.message as string}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{timeAgo(n.created_at as string)}</p>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-zinc-100 px-4 py-2 text-center text-xs font-medium text-brand-700 hover:bg-zinc-50"
          >
            View all
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const user = useAppSelector((s) => s.auth.user);
  const refresh = useAppSelector((s) => s.auth.refresh);
  const dispatch = useAppDispatch();
  const [logout] = useCreateMutation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  if (!user) return null;
  const initials = `${user.first_name[0] ?? ""}${user.last_name[0] ?? ""}`.toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-md py-1 pr-2 pl-1 hover:bg-zinc-100">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
          {initials}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-medium text-zinc-900">{user.full_name}</span>
          <span className="block text-[11px] text-zinc-500">{user.role_display}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-56 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-xl">
          <div className="border-b border-zinc-100 px-3 py-2">
            <p className="truncate font-medium">{user.email}</p>
            <p className="text-xs text-zinc-500">
              {user.role_display}
              {user.branch_name ? ` · ${user.branch_name}` : ""}
            </p>
          </div>
          <Link to="/settings?tab=profile" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-zinc-50">
            <FileText className="size-4 text-zinc-400" /> My profile
          </Link>
          <button
            onClick={async () => {
              try {
                await logout({ path: "auth/logout/", body: { refresh } });
              } finally {
                dispatch(loggedOut());
                dispatch(api.util.resetApiState());
              }
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-full">
      <aside className="no-print hidden w-60 shrink-0 lg:block">
        <div className="fixed inset-y-0 w-60">
          <Sidebar />
        </div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </div>
          <button className="absolute top-3 left-66 rounded bg-white p-1" onClick={() => setMobileOpen(false)}>
            <X className="size-4" />
          </button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur lg:px-6">
          <button className="rounded p-1.5 hover:bg-zinc-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menu">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-1">
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
