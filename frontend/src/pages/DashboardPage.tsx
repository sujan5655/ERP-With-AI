import { AlertTriangle, ArrowDownRight, ArrowUpRight, Banknote, Boxes, HandCoins, Plus, Receipt, ShoppingCart, TrendingUp } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAppSelector, useCan } from "../app/hooks";
import { Badge, Button, Card, CardHeader, PageHeader, PageLoader, StatCard, StatusBadge } from "../components/ui";
import { compact, date, money, num, toNumber } from "../lib/format";
import type { Row } from "../lib/types";
import { useGetQuery } from "../services/api";

function Change({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span>vs last month: —</span>;
  const up = value >= 0;
  return (
    <span className={up ? "text-emerald-600" : "text-red-600"}>
      {up ? <ArrowUpRight className="inline size-3" /> : <ArrowDownRight className="inline size-3" />}
      {Math.abs(value)}% <span className="text-zinc-500">vs same period last month</span>
    </span>
  );
}

const tooltipStyle = { fontSize: 12, borderRadius: 8, border: "1px solid #e4e4e7" };

export default function DashboardPage() {
  const { data, isLoading } = useGetQuery({ path: "dashboard/" }, { pollingInterval: 120000 });
  const user = useAppSelector((s) => s.auth.user);
  const can = useCan();
  const navigate = useNavigate();
  if (isLoading || !data) return <PageLoader />;
  const k = data.kpis as Row;
  const trend = (data.sales_trend as Row[]).map((r) => ({
    ...r,
    label: new Date(r.period + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    revenue: toNumber(r.revenue),
    profit: toNumber(r.profit),
  }));
  const branches = (data.sales_by_branch as Row[]).map((r) => ({ ...r, revenue: toNumber(r.revenue), profit: toNumber(r.profit) }));
  const hour = new Date().getHours();

  return (
    <div>
      <PageHeader
        title={`Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${user?.first_name}`}
        description={`Here's how the business is doing today, ${date(new Date().toISOString())}.`}
        actions={
          <>
            {can.write("sales") && (
              <Button icon={<Plus className="size-4" />} onClick={() => navigate("/sales/new")}>
                New invoice
              </Button>
            )}
            {can.write("purchasing") && (
              <Button variant="secondary" icon={<ShoppingCart className="size-4" />} onClick={() => navigate("/purchasing/new")}>
                New purchase order
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net sales this month" value={money(k.revenue_mtd)} icon={<TrendingUp className="size-5" />} sub={<Change value={k.revenue_change} />} />
        <StatCard
          label="Gross profit this month"
          value={money(k.gross_profit_mtd)}
          icon={<Banknote className="size-5" />}
          tone="violet"
          sub={`${k.gross_margin_mtd}% margin · ${num(k.orders_mtd)} invoices`}
        />
        <StatCard
          label="Receivables"
          value={money(k.receivables)}
          icon={<HandCoins className="size-5" />}
          tone={toNumber(k.overdue_receivables) > 0 ? "red" : "blue"}
          sub={<span className={toNumber(k.overdue_receivables) > 0 ? "text-red-600" : ""}>{money(k.overdue_receivables)} overdue · {k.overdue_invoices} invoices</span>}
          onClick={() => navigate("/sales?payment_status=OVERDUE")}
        />
        <StatCard
          label="Inventory value (at cost)"
          value={money(k.inventory_value)}
          icon={<Boxes className="size-5" />}
          tone="amber"
          sub={
            <span>
              {num(k.inventory_units)} units ·{" "}
              <span className={k.low_stock_count ? "text-amber-700" : ""}>{k.low_stock_count} low-stock lines</span>
            </span>
          }
          onClick={() => navigate("/inventory/reorder")}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Sales — last 30 days" subtitle="Net sales and gross profit per day" action={<span className="text-xs text-zinc-500">Today: <b className="text-zinc-800">{money(k.today_revenue)}</b></span>} />
          <div className="h-72 px-2 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ left: 8, right: 16 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1f8a7e" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#1f8a7e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#71717a" }} tickLine={false} axisLine={false} interval={4} />
                <YAxis tickFormatter={(v) => compact(v)} tick={{ fontSize: 11, fill: "#71717a" }} tickLine={false} axisLine={false} width={48} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(v as number)} />
                <Area type="monotone" dataKey="revenue" name="Net sales" stroke="#16736a" strokeWidth={2} fill="url(#rev)" />
                <Area type="monotone" dataKey="profit" name="Gross profit" stroke="#7c3aed" strokeWidth={1.5} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Sales by branch" subtitle="Last 30 days" />
          <div className="h-72 px-2 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branches} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => compact(v)} tick={{ fontSize: 11, fill: "#71717a" }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="branch" width={110} tick={{ fontSize: 11, fill: "#3f3f46" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(v as number)} />
                <Bar dataKey="revenue" name="Net sales" fill="#1f8a7e" radius={[0, 4, 4, 0]} barSize={14} />
                <Bar dataKey="profit" name="Gross profit" fill="#a78bfa" radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Top products" subtitle="By net sales, last 30 days" action={can.read("reports") && <Link to="/reports?r=products" className="text-xs text-brand-700 hover:underline">Report</Link>} />
          <ul className="divide-y divide-zinc-100">
            {(data.top_products as Row[]).map((p, i) => (
              <li key={p.product_id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex size-6 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-600">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.product}</p>
                  <p className="text-xs text-zinc-500">{num(p.quantity)} sold · {p.category}</p>
                </div>
                <div className="tabular text-right text-sm">
                  <p className="font-medium">{money(p.revenue)}</p>
                  <p className="text-xs text-emerald-600">+{money(p.profit, false)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-amber-500" /> Low stock
              </span>
            }
            subtitle={`${k.low_stock_count} lines at or below reorder level`}
            action={<Link to="/inventory/reorder" className="text-xs text-brand-700 hover:underline">Reorder planner</Link>}
          />
          <ul className="divide-y divide-zinc-100">
            {(data.low_stock as Row[]).length === 0 && <li className="px-4 py-8 text-center text-sm text-zinc-500">All stock is above reorder levels.</li>}
            {(data.low_stock as Row[]).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.product}</p>
                  <p className="text-xs text-zinc-500">{r.warehouse}</p>
                </div>
                <Badge tone={toNumber(r.quantity) === 0 ? "red" : "amber"}>
                  {num(r.quantity)} / {r.reorder_level}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Recent invoices" action={<Link to="/sales" className="text-xs text-brand-700 hover:underline">View all</Link>} />
          <ul className="divide-y divide-zinc-100">
            {(data.recent_sales as Row[]).map((s) => (
              <li key={s.id}>
                <Link to={`/sales/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{s.customer}</p>
                    <p className="text-xs text-zinc-500">
                      {s.number} · {date(s.date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular text-sm font-medium">{money(s.total)}</p>
                    {s.status === "DRAFT" ? <StatusBadge status="DRAFT" /> : <StatusBadge status={s.payment_status} />}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Payables to suppliers" value={money(k.payables)} icon={<Receipt className="size-5" />} tone="blue" onClick={() => navigate("/reports?r=payables")} />
        <StatCard label="Open purchase orders" value={num(k.open_purchase_orders)} sub={`${money(k.pending_receipts_value)} awaiting receipt`} icon={<ShoppingCart className="size-5" />} onClick={() => navigate("/purchasing?status=CONFIRMED")} />
        <StatCard label="Draft quotations" value={num(k.draft_sales_orders)} sub="Not yet invoiced" icon={<Receipt className="size-5" />} tone="violet" onClick={() => navigate("/sales?status=DRAFT")} />
        <StatCard label="Customers served this month" value={num(k.active_customers_mtd)} sub={`${k.unpaid_invoices} invoices with balance due`} icon={<HandCoins className="size-5" />} tone="amber" />
      </div>

      {(data.pending_purchase_orders as Row[]).length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Incoming stock" subtitle="Purchase orders awaiting goods receipt" />
          <ul className="divide-y divide-zinc-100">
            {(data.pending_purchase_orders as Row[]).map((p) => (
              <li key={p.id}>
                <Link to={`/purchasing/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-50">
                  <div>
                    <p className="text-sm font-medium">{p.supplier}</p>
                    <p className="text-xs text-zinc-500">{p.number}</p>
                  </div>
                  <div className="flex items-center gap-3 text-right text-sm">
                    <span className={p.overdue ? "text-red-600" : "text-zinc-500"}>Expected {date(p.expected_date)}</span>
                    <StatusBadge status={p.status} />
                    <span className="tabular w-32 font-medium">{money(p.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
