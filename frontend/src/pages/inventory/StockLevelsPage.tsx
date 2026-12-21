import { ArrowLeftRight, ClipboardList, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useCan } from "../../app/hooks";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { OptionSelect } from "../../components/ui/Lookup";
import { money, num, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useUpdateMutation } from "../../services/api";
import { AdjustModal, TransferModal } from "./modals";

export default function StockLevelsPage() {
  const [params] = useSearchParams();
  const can = useCan();
  const table = useTable("inventory/stock/", {
    filters: { low_stock: params.get("low_stock") ?? undefined, in_stock: undefined },
  });
  const [adjust, setAdjust] = useState<Row | null | undefined>(undefined);
  const [transfer, setTransfer] = useState<Row | null | undefined>(undefined);
  const [edit, setEdit] = useState<Row | null>(null);
  const [reorder, setReorder] = useState("");
  const [bin, setBin] = useState("");
  const [update, { isLoading: saving }] = useUpdateMutation();

  useEffect(() => {
    if (edit) {
      setReorder(String(edit.reorder_level));
      setBin(edit.bin_location ?? "");
    }
  }, [edit]);

  const writable = can.write("inventory");
  const columns: Column[] = [
    {
      key: "product_name",
      header: "Product",
      sortKey: "product__name",
      render: (r) => (
        <div>
          <div className="font-medium text-zinc-900">{r.product_name}</div>
          <div className="text-xs text-zinc-500">
            {r.sku} · {r.category_name}
          </div>
        </div>
      ),
    },
    { key: "warehouse_name", header: "Warehouse", sortKey: "warehouse__name" },
    { key: "bin_location", header: "Bin", render: (r) => r.bin_location || <span className="text-zinc-300">—</span> },
    {
      key: "quantity",
      header: "On hand",
      align: "right",
      sortKey: "quantity",
      render: (r) => (
        <Badge tone={toNumber(r.quantity) === 0 ? "red" : r.is_low ? "amber" : "green"}>
          {num(r.quantity)} {r.unit}
        </Badge>
      ),
    },
    { key: "reorder_level", header: "Reorder at", align: "right" },
    { key: "average_cost", header: "Avg cost", align: "right", render: (r) => money(r.average_cost, false) },
    { key: "stock_value", header: "Value", align: "right", sortKey: "value", render: (r) => money(r.stock_value, false) },
  ];
  if (writable)
    columns.push({
      key: "_a",
      header: "",
      align: "right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <button title="Edit reorder level / bin" className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" onClick={() => setEdit(r)}>
            <Pencil className="size-3.5" />
          </button>
          <button title="Adjust" className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" onClick={() => setAdjust(r)}>
            <ClipboardList className="size-3.5" />
          </button>
          <button title="Transfer" className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" onClick={() => setTransfer(r)}>
            <ArrowLeftRight className="size-3.5" />
          </button>
        </div>
      ),
    });

  return (
    <div>
      <PageHeader
        title="Stock levels"
        description="Quantity on hand and value per warehouse, at weighted-average cost."
        actions={
          writable && (
            <>
              <Button variant="secondary" icon={<ArrowLeftRight className="size-4" />} onClick={() => setTransfer(null)}>
                Transfer
              </Button>
              <Button icon={<ClipboardList className="size-4" />} onClick={() => setAdjust(null)}>
                Adjust stock
              </Button>
            </>
          )
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Search product, SKU, bin…" />
          <OptionSelect path="warehouses/" value={(table.filters.warehouse as string) ?? ""} onChange={(v) => table.setFilter("warehouse", v)} placeholder="All warehouses" className="w-auto" />
          <OptionSelect path="catalog/categories/" value={(table.filters.product__category as string) ?? ""} onChange={(v) => table.setFilter("product__category", v)} placeholder="All categories" className="w-auto" />
          <Select className="w-auto" value={(table.filters.low_stock as string) ?? ""} onChange={(e) => table.setFilter("low_stock", e.target.value)}>
            <option value="">All stock</option>
            <option value="true">Low stock only</option>
            <option value="false">Healthy stock</option>
          </Select>
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} />
      </Card>
      <AdjustModal open={adjust !== undefined} preset={adjust} onClose={() => setAdjust(undefined)} />
      <TransferModal open={transfer !== undefined} preset={transfer} onClose={() => setTransfer(undefined)} />
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Stock settings"
        description={edit ? `${edit.product_name} @ ${edit.warehouse_name}` : ""}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
            <Button
              loading={saving}
              onClick={async () => {
                try {
                  await update({ path: `inventory/stock/${edit!.id}/`, body: { reorder_level: Number(reorder), bin_location: bin } }).unwrap();
                  toast.success("Saved");
                  setEdit(null);
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Reorder level" hint="You'll be alerted when stock falls to this level.">
            <Input type="number" min="0" value={reorder} onChange={(e) => setReorder(e.target.value)} />
          </Field>
          <Field label="Bin / shelf location">
            <Input value={bin} onChange={(e) => setBin(e.target.value)} placeholder="e.g. A-03-2" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
