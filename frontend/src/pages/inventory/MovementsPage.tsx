import { Card, Input, PageHeader, Select } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { OptionSelect } from "../../components/ui/Lookup";
import { dateTime, money, num, toNumber } from "../../lib/format";

const TYPES = [
  ["OPENING", "Opening stock"], ["PURCHASE", "Purchase receipt"], ["SALE", "Sale"], ["SALE_RETURN", "Sale return"],
  ["TRANSFER_IN", "Transfer in"], ["TRANSFER_OUT", "Transfer out"], ["ADJUSTMENT_IN", "Adjustment (gain)"], ["ADJUSTMENT_OUT", "Adjustment (loss)"],
];

const columns: Column[] = [
  { key: "created_at", header: "Date", sortKey: "created_at", render: (r) => <span className="whitespace-nowrap">{dateTime(r.created_at)}</span> },
  { key: "product_name", header: "Product", render: (r) => <div><div className="font-medium text-zinc-900">{r.product_name}</div><div className="text-xs text-zinc-500">{r.sku}</div></div> },
  { key: "warehouse_name", header: "Warehouse" },
  { key: "movement_type_display", header: "Type" },
  { key: "reference", header: "Reference", render: (r) => <span className="font-mono text-xs">{r.reference || "—"}</span> },
  {
    key: "signed_quantity",
    header: "Qty",
    align: "right",
    render: (r) => <span className={toNumber(r.signed_quantity) > 0 ? "text-emerald-700" : "text-red-600"}>{toNumber(r.signed_quantity) > 0 ? "+" : ""}{num(r.signed_quantity)}</span>,
  },
  { key: "unit_cost", header: "Unit cost", align: "right", render: (r) => money(r.unit_cost, false) },
  { key: "balance_after", header: "Balance", align: "right", render: (r) => num(r.balance_after) },
  { key: "created_by_name", header: "By", render: (r) => <span className="text-xs text-zinc-500">{r.created_by_name ?? "System"}</span> },
];

export default function MovementsPage() {
  const table = useTable("inventory/movements/", { pageSize: 30 });
  return (
    <div>
      <PageHeader title="Stock ledger" description="Every unit in and out, with running balance — the audit trail for inventory." />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Product, SKU or reference…" />
          <OptionSelect path="warehouses/" value={(table.filters.warehouse as string) ?? ""} onChange={(v) => table.setFilter("warehouse", v)} placeholder="All warehouses" className="w-auto" />
          <Select className="w-auto" value={(table.filters.movement_type as string) ?? ""} onChange={(e) => table.setFilter("movement_type", e.target.value)}>
            <option value="">All types</option>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Input type="date" className="w-auto" value={(table.filters.date_from as string) ?? ""} onChange={(e) => table.setFilter("date_from", e.target.value)} />
          <span className="text-xs text-zinc-400">to</span>
          <Input type="date" className="w-auto" value={(table.filters.date_to as string) ?? ""} onChange={(e) => table.setFilter("date_to", e.target.value)} />
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} dense />
      </Card>
    </div>
  );
}
