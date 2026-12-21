import { Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCan } from "../../app/hooks";
import { Button, Card, Input, PageHeader, Select, StatusBadge } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { OptionSelect } from "../../components/ui/Lookup";
import { date, money, today, toNumber } from "../../lib/format";

const columns: Column[] = [
  {
    key: "number",
    header: "Number",
    sortKey: "order_number",
    render: (r) => (
      <div>
        <div className="font-mono text-xs font-medium text-zinc-900">{r.invoice_number ?? r.order_number}</div>
        {r.invoice_number && <div className="font-mono text-[11px] text-zinc-400">{r.order_number}</div>}
      </div>
    ),
  },
  { key: "order_date", header: "Date", sortKey: "order_date", render: (r) => date(r.order_date) },
  { key: "customer_name", header: "Customer", render: (r) => <span className="font-medium text-zinc-900">{r.customer_name}</span> },
  { key: "warehouse_name", header: "Warehouse", render: (r) => <span className="text-zinc-500">{r.warehouse_name}</span> },
  { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} label={r.status_display} /> },
  { key: "grand_total", header: "Total", align: "right", sortKey: "grand_total", render: (r) => money(r.grand_total, false) },
  {
    key: "balance_due",
    header: "Balance",
    align: "right",
    render: (r) => (r.status === "CONFIRMED" && toNumber(r.balance_due) > 0 ? <span className="font-medium">{money(r.balance_due, false)}</span> : <span className="text-zinc-300">—</span>),
  },
  {
    key: "payment_status",
    header: "Payment",
    render: (r) => {
      const overdue = r.status === "CONFIRMED" && toNumber(r.balance_due) > 0 && r.due_date && r.due_date < today();
      return overdue ? <StatusBadge status="OVERDUE" /> : <StatusBadge status={r.payment_status} />;
    },
  },
];

export default function SalesOrdersPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const can = useCan();
  const table = useTable("sales/orders/", {
    filters: { status: params.get("status") ?? undefined, payment_status: params.get("payment_status") ?? undefined },
  });
  return (
    <div>
      <PageHeader
        title="Sales & invoices"
        description="Quotations become VAT invoices when confirmed; stock is deducted at that moment."
        actions={can.write("sales") && <Button icon={<Plus className="size-4" />} onClick={() => navigate("/sales/new")}>New sale</Button>}
      />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Invoice #, customer, phone…" />
          <Select className="w-auto" value={(table.filters.status as string) ?? ""} onChange={(e) => table.setFilter("status", e.target.value)}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft / quotation</option>
            <option value="CONFIRMED">Invoiced</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Select className="w-auto" value={(table.filters.payment_status as string) ?? ""} onChange={(e) => table.setFilter("payment_status", e.target.value)}>
            <option value="">Any payment</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Partially paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
          </Select>
          <OptionSelect path="company/branches/" value={(table.filters.warehouse__branch as string) ?? ""} onChange={(v) => table.setFilter("warehouse__branch", v)} placeholder="All branches" className="w-auto" />
          <Input type="date" className="w-auto" value={(table.filters.date_from as string) ?? ""} onChange={(e) => table.setFilter("date_from", e.target.value)} />
          <span className="text-xs text-zinc-400">to</span>
          <Input type="date" className="w-auto" value={(table.filters.date_to as string) ?? ""} onChange={(e) => table.setFilter("date_to", e.target.value)} />
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} onRowClick={(r) => navigate(`/sales/${r.id}`)} />
      </Card>
    </div>
  );
}
