import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { useAppSelector } from "../../app/hooks";
import { Button, Card, CardHeader, Input, PageHeader, PageLoader, Select } from "../../components/ui";
import { cn } from "../../lib/cn";
import { compact, daysAgo, humanize, money, num, today, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { downloadFile, useGetQuery } from "../../services/api";

type Col = { label: string; type: "money" | "number" | "text" };

const PRESETS: [string, () => [string, string]][] = [
  ["Last 7 days", () => [daysAgo(6), today()]],
  ["Last 30 days", () => [daysAgo(29), today()]],
  ["This month", () => [today().slice(0, 8) + "01", today()]],
  ["Last 90 days", () => [daysAgo(89), today()]],
  ["This year", () => [today().slice(0, 5) + "01-01", today()]],
];

const fmt = (c: Col, v: unknown) => (v === null || v === undefined ? "—" : c.type === "money" ? money(v as string, false) : c.type === "number" ? num(v as string) : String(v));
const LABELS: Record<string, string> = {
  cogs: "Cost of goods sold", vat_collected: "VAT collected", gross_margin_percent: "Gross margin", invoiced_total: "Invoiced (incl. VAT)",
  average_order_value: "Average invoice", output_vat: "Output VAT", input_vat: "Input VAT", net_vat_payable: "Net VAT payable",
  taxable_sales: "Taxable sales", taxable_purchases: "Taxable purchases", current: "Not yet due", d1_30: "1–30 days overdue",
  d31_60: "31–60 days", d61_90: "61–90 days", d90_plus: "90+ days", total: "Total outstanding", value: "Cost value",
  retail_value: "Retail value", orders: "Invoices",
};
const SERIES_COLORS = ["#16736a", "#8b5cf6", "#f59e0b"];

function ReportTable({ columns, rows }: { columns: Record<string, Col>; rows: Row[] }) {
  const keys = Object.keys(columns);
  const totals = keys.map((k) => (columns[k].type === "money" ? rows.reduce((s, r) => s + toNumber(r[k]), 0) : null));
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-50/70">
            {keys.map((k) => (
              <th key={k} className={cn("px-4 py-2.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-zinc-500 uppercase", columns[k].type === "text" ? "text-left" : "text-right")}>
                {columns[k].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.length === 0 && (
            <tr><td colSpan={keys.length} className="py-10 text-center text-zinc-500">No data for this period.</td></tr>
          )}
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-zinc-50">
              {keys.map((k) => (
                <td key={k} className={cn("px-4 py-2", columns[k].type === "text" ? "text-zinc-800" : "tabular text-right")}>
                  {fmt(columns[k], r[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && totals.some((t) => t !== null) && (
          <tfoot>
            <tr className="border-t-2 border-zinc-200 font-semibold">
              {keys.map((k, i) => (
                <td key={k} className={cn("px-4 py-2", columns[k].type === "text" ? "" : "tabular text-right")}>
                  {i === 0 ? "Total" : totals[i] !== null ? money(totals[i]!, false) : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const kind = params.get("r") ?? "sales";
  const [range, setRange] = useState<[string, string]>([daysAgo(29), today()]);
  const token = useAppSelector((s) => s.auth.access);
  const { data: list } = useGetQuery({ path: "reports/" });
  const { data: report, isFetching } = useGetQuery({ path: `reports/${kind}/`, params: { start_date: range[0], end_date: range[1] } });
  const reports = (list as unknown as Row[]) ?? [];

  const chart = report?.chart as { type: "bar" | "line"; x: string; series: string[] } | undefined;
  const columns = (report?.columns ?? {}) as Record<string, Col>;
  const rows = (report?.rows ?? []) as Row[];
  const chartData = (chart?.type === "line" ? rows : rows.slice(0, 20)).map((r) => ({ ...r, ...Object.fromEntries((chart?.series ?? []).map((s) => [s, toNumber(r[s])])) }));
  const summary = report?.summary as Row | undefined;

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Sales, profit, inventory, receivables and VAT — export any report to CSV."
        actions={
          <>
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
            <Button
              variant="secondary"
              icon={<Download className="size-4" />}
              onClick={() =>
                downloadFile(`reports/${kind}/?start_date=${range[0]}&end_date=${range[1]}&export=csv`, `${kind}_${range[0]}_${range[1]}.csv`, token).catch(() =>
                  toast.error("Export failed"),
                )
              }
            >
              Export CSV
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="no-print h-fit p-2">
          {reports.map((r) => (
            <button
              key={r.key}
              onClick={() => setParams({ r: r.key })}
              className={cn("block w-full rounded-md px-3 py-1.5 text-left text-sm", r.key === kind ? "bg-brand-50 font-medium text-brand-800" : "text-zinc-600 hover:bg-zinc-50")}
            >
              {r.title}
            </button>
          ))}
        </Card>
        <div className="min-w-0 space-y-4">
          {!report ? (
            <PageLoader />
          ) : (
            <>
              <Card className="no-print flex flex-wrap items-center gap-2 p-3">
                {report.date_free ? (
                  <span className="text-sm text-zinc-500">As of today — this report isn't date-filtered.</span>
                ) : (
                  <>
                    <Select className="w-auto" value="" onChange={(e) => { const p = PRESETS.find(([l]) => l === e.target.value); if (p) setRange(p[1]()); }}>
                      <option value="">Quick range…</option>
                      {PRESETS.map(([l]) => <option key={l}>{l}</option>)}
                    </Select>
                    <Input type="date" className="w-auto" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} />
                    <span className="text-xs text-zinc-400">to</span>
                    <Input type="date" className="w-auto" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} />
                  </>
                )}
                {isFetching && <span className="text-xs text-zinc-400">Updating…</span>}
              </Card>

              {summary && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {Object.entries(summary).map(([k, v]) => (
                    <Card key={k} className="p-3">
                      <p className="text-xs text-zinc-500">{LABELS[k] ?? humanize(k)}</p>
                      <p className="tabular mt-0.5 text-base font-semibold">
                        {k.includes("percent") ? `${v}%` : k === "orders" || k.includes("units") ? num(v as string) : money(v as string)}
                      </p>
                    </Card>
                  ))}
                </div>
              )}

              {chart && rows.length > 0 && (
                <Card className="p-4">
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      {chart.type === "line" ? (
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                          <XAxis dataKey={chart.x} tick={{ fontSize: 11, fill: "#71717a" }} tickLine={false} axisLine={false} minTickGap={20} />
                          <YAxis tickFormatter={(v) => compact(v)} tick={{ fontSize: 11, fill: "#71717a" }} tickLine={false} axisLine={false} width={50} />
                          <Tooltip formatter={(v) => money(v as number)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => columns[v]?.label ?? v} />
                          {chart.series.map((s, i) => <Line key={s} type="monotone" dataKey={s} stroke={SERIES_COLORS[i]} strokeWidth={2} dot={false} />)}
                        </LineChart>
                      ) : (
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                          <XAxis dataKey={chart.x} tick={{ fontSize: 10, fill: "#71717a" }} tickLine={false} axisLine={false} interval={0} angle={chartData.length > 6 ? -25 : 0} textAnchor={chartData.length > 6 ? "end" : "middle"} height={chartData.length > 6 ? 70 : 30} />
                          <YAxis tickFormatter={(v) => compact(v)} tick={{ fontSize: 11, fill: "#71717a" }} tickLine={false} axisLine={false} width={50} />
                          <Tooltip formatter={(v) => money(v as number)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => columns[v]?.label ?? v} />
                          {chart.series.map((s, i) => <Bar key={s} dataKey={s} fill={SERIES_COLORS[i]} radius={[4, 4, 0, 0]} maxBarSize={36} />)}
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}

              <Card>
                <CardHeader title={report.title as string} subtitle={report.date_free ? undefined : `${range[0]} to ${range[1]}`} />
                <ReportTable columns={columns} rows={rows} />
              </Card>
              {report.secondary && (
                <Card>
                  <CardHeader title={(report.secondary as Row).title} />
                  <ReportTable columns={(report.secondary as Row).columns} rows={(report.secondary as Row).rows} />
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
