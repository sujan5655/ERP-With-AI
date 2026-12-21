import { Plus } from "lucide-react";
import { useState } from "react";
import { useCan } from "../../app/hooks";
import { Button, Card, PageHeader, Select } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { dateTime, money, num, toNumber } from "../../lib/format";
import { AdjustModal, REASONS } from "./modals";

const columns: Column[] = [
  { key: "adjustment_number", header: "Adjustment #", render: (r) => <span className="font-mono text-xs font-medium">{r.adjustment_number}</span> },
  { key: "created_at", header: "Date", sortKey: "created_at", render: (r) => dateTime(r.created_at) },
  { key: "product_name", header: "Product" },
  { key: "warehouse_name", header: "Warehouse" },
  { key: "reason_display", header: "Reason" },
  { key: "previous_quantity", header: "System", align: "right", render: (r) => num(r.previous_quantity) },
  { key: "counted_quantity", header: "Counted", align: "right", render: (r) => num(r.counted_quantity) },
  {
    key: "difference",
    header: "Difference",
    align: "right",
    render: (r) => <span className={toNumber(r.difference) > 0 ? "text-emerald-700" : "text-red-600"}>{toNumber(r.difference) > 0 ? "+" : ""}{num(r.difference)}</span>,
  },
  { key: "value_impact", header: "Value impact", align: "right", render: (r) => <span className={toNumber(r.value_impact) < 0 ? "text-red-600" : ""}>{money(r.value_impact, false)}</span> },
  { key: "created_by_name", header: "By", render: (r) => <span className="text-xs text-zinc-500">{r.created_by_name}</span> },
];

export default function AdjustmentsPage() {
  const table = useTable("inventory/adjustments/");
  const [open, setOpen] = useState(false);
  const can = useCan();
  return (
    <div>
      <PageHeader
        title="Stock adjustments"
        description="Physical counts, damages and write-offs with their cost impact."
        actions={can.write("inventory") && <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>New adjustment</Button>}
      />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Adjustment #, product…" />
          <Select className="w-auto" value={(table.filters.reason as string) ?? ""} onChange={(e) => table.setFilter("reason", e.target.value)}>
            <option value="">All reasons</option>
            {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} />
      </Card>
      <AdjustModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
