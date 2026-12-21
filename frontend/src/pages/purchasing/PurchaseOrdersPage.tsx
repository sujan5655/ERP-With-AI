import { Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCan } from "../../app/hooks";
import { Button, Card, PageHeader, Select, StatusBadge } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { OptionSelect } from "../../components/ui/Lookup";
import { date, money, today, toNumber } from "../../lib/format";

const columns: Column[] = [
  { key: "order_number", header: "PO #", sortKey: "order_number", render: (r) => <span className="font-mono text-xs font-medium text-zinc-900">{r.order_number}</span> },
  { key: "order_date", header: "Date", sortKey: "order_date", render: (r) => date(r.order_date) },
  { key: "supplier_name", header: "Supplier", render: (r) => <span className="font-medium text-zinc-900">{r.supplier_name}</span> },
  { key: "warehouse_name", header: "Deliver to", render: (r) => <span className="text-zinc-500">{r.warehouse_name}</span> },
  {
    key: "expected_date",
    header: "Expected",
    render: (r) => {
      const late = ["CONFIRMED", "PARTIALLY_RECEIVED"].includes(r.status) && r.expected_date && r.expected_date < today();
      return <span className={late ? "font-medium text-red-600" : ""}>{date(r.expected_date)}</span>;
    },
  },
  { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} label={r.status_display} /> },
  { key: "grand_total", header: "Total", align: "right", sortKey: "grand_total", render: (r) => money(r.grand_total, false) },
  { key: "balance_due", header: "To pay", align: "right", render: (r) => (r.payment_status !== "NOT_BILLED" && toNumber(r.balance_due) > 0 ? money(r.balance_due, false) : <span className="text-zinc-300">—</span>) },
  { key: "payment_status", header: "Payment", render: (r) => <StatusBadge status={r.payment_status} /> },
];

export default function PurchaseOrdersPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const can = useCan();
  const table = useTable("purchasing/orders/", { filters: { status: params.get("status") ?? undefined } });
  return (
    <div>
      <PageHeader
        title="Purchase orders"
        description="Order from suppliers, receive goods (in full or in part) and settle bills."
        actions={can.write("purchasing") && <Button icon={<Plus className="size-4" />} onClick={() => navigate("/purchasing/new")}>New purchase order</Button>}
      />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="PO #, supplier, bill #…" />
          <Select className="w-auto" value={(table.filters.status as string) ?? ""} onChange={(e) => table.setFilter("status", e.target.value)}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="CONFIRMED">Ordered</option>
            <option value="PARTIALLY_RECEIVED">Partially received</option>
            <option value="RECEIVED">Received</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <OptionSelect path="suppliers/" value={(table.filters.supplier as string) ?? ""} onChange={(v) => table.setFilter("supplier", v)} placeholder="All suppliers" className="w-auto" />
          <OptionSelect path="warehouses/" value={(table.filters.warehouse as string) ?? ""} onChange={(v) => table.setFilter("warehouse", v)} placeholder="All warehouses" className="w-auto" />
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} onRowClick={(r) => navigate(`/purchasing/${r.id}`)} />
      </Card>
    </div>
  );
}
