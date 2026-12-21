import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useCan } from "../../app/hooks";
import { Badge, Button, Card, ConfirmDialog, PageHeader, PageLoader } from "../../components/ui";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { money, num, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation, useGetQuery } from "../../services/api";

export default function ReorderPage() {
  const { data, isLoading, isFetching } = useGetQuery({ path: "inventory/stock/reorder-suggestions/" });
  const [create, { isLoading: creating }] = useCreateMutation();
  const [confirm, setConfirm] = useState(false);
  const [created, setCreated] = useState<Row[]>([]);
  const can = useCan();
  if (isLoading) return <PageLoader />;
  const rows = (data as unknown as Row[]) ?? [];
  const actionable = rows.filter((r) => r.supplier_id && toNumber(r.suggested_quantity) > 0);
  const value = actionable.reduce((s, r) => s + toNumber(r.suggested_quantity) * toNumber(r.unit_cost), 0);

  const columns: Column[] = [
    { key: "priority", header: "Priority", render: (r) => <Badge tone={r.priority === "HIGH" ? "red" : "amber"}>{r.priority.toLowerCase()}</Badge> },
    { key: "product", header: "Product", render: (r) => <div><div className="font-medium text-zinc-900">{r.product}</div><div className="text-xs text-zinc-500">{r.sku}</div></div> },
    { key: "warehouse", header: "Warehouse" },
    { key: "quantity", header: "On hand", align: "right", render: (r) => num(r.quantity) },
    { key: "reorder_level", header: "Reorder at", align: "right" },
    { key: "on_order", header: "On order", align: "right", render: (r) => (toNumber(r.on_order) ? num(r.on_order) : "—") },
    { key: "suggested_quantity", header: "Suggested", align: "right", render: (r) => <b>{num(r.suggested_quantity)}</b> },
    { key: "cost", header: "Est. cost", align: "right", render: (r) => money(toNumber(r.suggested_quantity) * toNumber(r.unit_cost), false) },
    { key: "supplier", header: "Supplier", render: (r) => r.supplier ?? <span className="text-amber-700">No preferred supplier</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Reorder planner"
        description="Lines at or below reorder level. Suggestions top stock up to twice the reorder level, net of open purchase orders."
        actions={
          can.write("purchasing") && (
            <Button icon={<Sparkles className="size-4" />} disabled={!actionable.length} onClick={() => setConfirm(true)}>
              Draft purchase orders ({actionable.length})
            </Button>
          )
        }
      />
      {created.length > 0 && (
        <Card className="mb-4 border-emerald-200 bg-emerald-50/50 p-4 text-sm">
          <p className="font-medium text-emerald-800">Created {created.length} draft purchase order(s). Review and confirm them:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {created.map((o) => (
              <Link key={o.id} to={`/purchasing/${o.id}`} className="rounded border border-emerald-200 bg-white px-2 py-1 text-xs hover:border-emerald-400">
                {o.order_number} · {o.supplier}
              </Link>
            ))}
          </div>
        </Card>
      )}
      <Card>
        <DataTable columns={columns} rows={rows} loading={isFetching && !rows.length} empty="Nothing to reorder — all stock is above reorder levels." />
      </Card>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Draft purchase orders?"
        message={
          <>
            This creates one <b>draft</b> purchase order per supplier and warehouse for {actionable.length} line(s), worth about{" "}
            <b>{money(value)}</b> before VAT. Nothing is sent to suppliers until you confirm each order.
          </>
        }
        confirmLabel="Create drafts"
        loading={creating}
        onConfirm={async () => {
          try {
            const r = await create({ path: "inventory/stock/generate-reorder-pos/", body: {} }).unwrap();
            setCreated(r.orders as Row[]);
            toast.success(`${r.created} draft purchase order(s) created`);
          } catch (e) {
            toast.error(errorMessage(e));
          }
          setConfirm(false);
        }}
      />
    </div>
  );
}
