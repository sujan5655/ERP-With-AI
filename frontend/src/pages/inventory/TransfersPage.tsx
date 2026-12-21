import { ArrowRight, Plus } from "lucide-react";
import { useState } from "react";
import { useCan } from "../../app/hooks";
import { Button, Card, PageHeader } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { dateTime, money, num, toNumber } from "../../lib/format";
import { TransferModal } from "./modals";

const columns: Column[] = [
  { key: "transfer_number", header: "Transfer #", render: (r) => <span className="font-mono text-xs font-medium">{r.transfer_number}</span> },
  { key: "created_at", header: "Date", sortKey: "created_at", render: (r) => dateTime(r.created_at) },
  { key: "product_name", header: "Product" },
  {
    key: "route",
    header: "Route",
    render: (r) => (
      <span className="inline-flex items-center gap-1.5 text-sm">
        {r.from_warehouse_name} <ArrowRight className="size-3 text-zinc-400" /> {r.to_warehouse_name}
      </span>
    ),
  },
  { key: "quantity", header: "Qty", align: "right", render: (r) => num(r.quantity) },
  { key: "value", header: "Value", align: "right", render: (r) => money(toNumber(r.quantity) * toNumber(r.unit_cost), false) },
  { key: "created_by_name", header: "By", render: (r) => <span className="text-xs text-zinc-500">{r.created_by_name}</span> },
];

export default function TransfersPage() {
  const table = useTable("inventory/transfers/");
  const [open, setOpen] = useState(false);
  const can = useCan();
  return (
    <div>
      <PageHeader
        title="Stock transfers"
        description="Inter-warehouse movements, e.g. central warehouse to showroom."
        actions={can.write("inventory") && <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>New transfer</Button>}
      />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Transfer #, product…" />
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} />
      </Card>
      <TransferModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
