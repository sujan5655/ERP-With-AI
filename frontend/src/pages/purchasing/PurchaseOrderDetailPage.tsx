import { ArrowLeft, Ban, PackageCheck, Pencil, Printer, Send, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useCan } from "../../app/hooks";
import { DocumentView, ItemsTable } from "../../components/DocumentView";
import { PaymentModal, Totals } from "../../components/orders";
import { Button, Card, CardHeader, ConfirmDialog, Input, Modal, PageHeader, PageLoader, StatusBadge } from "../../components/ui";
import { date, dateTime, money, num, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation, useGetQuery, useRemoveMutation } from "../../services/api";

export default function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const can = useCan();
  const { data: o, isLoading } = useGetQuery({ path: `purchasing/orders/${id}/` });
  const [post, { isLoading: posting }] = useCreateMutation();
  const [remove] = useRemoveMutation();
  const [dialog, setDialog] = useState<"" | "confirm" | "cancel" | "delete" | "receive" | "pay">("");
  const [receiving, setReceiving] = useState<Record<number, string>>({});

  if (isLoading || !o) return <PageLoader />;
  const writable = can.write("purchasing");
  const items = o.items as Row[];
  const receivable = ["CONFIRMED", "PARTIALLY_RECEIVED"].includes(o.status);
  const billable = ["CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"].includes(o.status);

  const act = async (path: string, ok: string, body: Row = {}) => {
    try {
      await post({ path: `purchasing/orders/${id}/${path}/`, body }).unwrap();
      toast.success(ok);
      setDialog("");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const openReceive = () => {
    setReceiving(Object.fromEntries(items.map((i) => [i.id, String(toNumber(i.remaining_quantity))])));
    setDialog("receive");
  };

  return (
    <div>
      <PageHeader
        back={
          <Link to="/purchasing" className="mb-1 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 no-print">
            <ArrowLeft className="size-3" /> Purchase orders
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            {o.order_number}
            <StatusBadge status={o.status} label={o.status_display} />
            <StatusBadge status={o.payment_status} />
          </span>
        }
        description={`${o.supplier_name} → ${o.warehouse_name} · created by ${o.created_by_name ?? "system"} on ${dateTime(o.created_at)}`}
        actions={
          <>
            {o.status === "DRAFT" && writable && (
              <>
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setDialog("delete")}>Delete</Button>
                <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => navigate(`/purchasing/${id}/edit`)}>Edit</Button>
                <Button icon={<Send className="size-4" />} onClick={() => setDialog("confirm")}>Place order</Button>
              </>
            )}
            {o.status === "CONFIRMED" && writable && toNumber(o.amount_paid) === 0 && (
              <Button variant="ghost" icon={<Ban className="size-4" />} onClick={() => setDialog("cancel")}>Cancel</Button>
            )}
            {receivable && can.write("inventory") && (
              <Button icon={<PackageCheck className="size-4" />} onClick={openReceive}>Receive goods</Button>
            )}
            {billable && toNumber(o.balance_due) > 0 && can.write("payments") && (
              <Button variant="secondary" icon={<Wallet className="size-4" />} onClick={() => setDialog("pay")}>Record payment</Button>
            )}
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_300px]">
        <DocumentView
          title="Purchase order"
          number={o.order_number}
          watermark={o.status === "CANCELLED" ? "Cancelled" : o.status === "DRAFT" ? "Draft" : undefined}
          meta={[
            ["Order date", date(o.order_date)],
            ["Expected", date(o.expected_date)],
            ["Deliver to", o.warehouse_name],
            ...(o.supplier_reference ? ([["Supplier bill", o.supplier_reference]] as [string, string][]) : []),
          ]}
          partyLabel="Supplier"
          party={o.supplier_detail}
          footer={o.notes ? <p className="whitespace-pre-line">{o.notes}</p> : undefined}
        >
          <ItemsTable
            head={[{ label: "#" }, { label: "Item" }, { label: "Ordered", right: true }, { label: "Received", right: true }, { label: "Unit cost", right: true }, { label: "VAT", right: true }, { label: "Amount", right: true }]}
            rows={items.map((i, n) => [
              n + 1,
              <div><div className="font-medium text-zinc-900">{i.product_name}</div><div className="text-xs text-zinc-500">{i.sku}</div></div>,
              `${num(i.quantity)} ${i.unit}`,
              <span className={toNumber(i.received_quantity) >= toNumber(i.quantity) ? "text-emerald-700" : toNumber(i.received_quantity) > 0 ? "text-amber-700" : "text-zinc-400"}>{num(i.received_quantity)}</span>,
              money(i.unit_cost, false),
              `${num(i.tax_rate)}%`,
              money(i.subtotal, false),
            ])}
          />
          <div className="mt-4 flex justify-end">
            <Totals
              rows={[["Subtotal", money(o.subtotal)], ["VAT", money(o.tax_total)]]}
              total={money(o.grand_total)}
              extra={billable ? [["Paid", money(o.amount_paid)], ["Balance due", <b>{money(o.balance_due)}</b>]] : undefined}
            />
          </div>
        </DocumentView>

        <div className="no-print space-y-4">
          <Card>
            <CardHeader title="Supplier payments" />
            {(o.payments as Row[]).length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">No payments recorded.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {(o.payments as Row[]).map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <div className={p.status === "VOID" ? "text-zinc-400 line-through" : "font-medium"}>{money(p.amount)}</div>
                      <div className="text-xs text-zinc-500">{p.payment_method} · {date(p.payment_date)}</div>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400">{p.payment_number}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4 text-sm">
            <p className="text-xs font-medium text-zinc-500">Timeline</p>
            <ul className="mt-2 space-y-1.5 text-xs text-zinc-600">
              <li>Created {dateTime(o.created_at)}</li>
              {o.confirmed_at && <li>Ordered {dateTime(o.confirmed_at)}</li>}
              {o.received_at && <li>Fully received {dateTime(o.received_at)}</li>}
            </ul>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === "confirm"}
        onClose={() => setDialog("")}
        title="Place this order?"
        message={<>The PO is locked and becomes payable to <b>{o.supplier_name}</b> ({money(o.grand_total)}).</>}
        confirmLabel="Place order"
        loading={posting}
        onConfirm={() => act("confirm", "Order placed")}
      />
      <ConfirmDialog open={dialog === "cancel"} onClose={() => setDialog("")} title="Cancel purchase order?" message="Nothing has been received, so no stock changes." danger confirmLabel="Cancel order" loading={posting} onConfirm={() => act("cancel", "Order cancelled")} />
      <ConfirmDialog
        open={dialog === "delete"}
        onClose={() => setDialog("")}
        title="Delete draft?"
        message="The draft purchase order will be permanently deleted."
        danger
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await remove({ path: `purchasing/orders/${id}/` }).unwrap();
            toast.success("Draft deleted");
            navigate("/purchasing");
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
      <Modal
        open={dialog === "receive"}
        onClose={() => setDialog("")}
        title="Receive goods"
        description={`Into ${o.warehouse_name}. Enter what actually arrived — the rest stays on order.`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog("")}>Cancel</Button>
            <Button
              loading={posting}
              onClick={() =>
                act("receive", "Goods received into stock", {
                  lines: Object.entries(receiving).map(([item, quantity]) => ({ item: Number(item), quantity: quantity || 0 })),
                })
              }
            >
              Post goods receipt
            </Button>
          </>
        }
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
              <th className="py-1.5 text-left">Item</th>
              <th className="py-1.5 text-right">Ordered</th>
              <th className="py-1.5 text-right">Received</th>
              <th className="w-28 py-1.5 text-right">Receive now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="py-2">{i.product_name}</td>
                <td className="py-2 text-right">{num(i.quantity)}</td>
                <td className="py-2 text-right">{num(i.received_quantity)}</td>
                <td className="py-2 pl-3">
                  <Input
                    type="number"
                    min="0"
                    max={toNumber(i.remaining_quantity)}
                    step="any"
                    className="text-right"
                    disabled={toNumber(i.remaining_quantity) === 0}
                    value={receiving[i.id] ?? ""}
                    onChange={(e) => setReceiving({ ...receiving, [i.id]: e.target.value })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Modal>
      <PaymentModal open={dialog === "pay"} onClose={() => setDialog("")} kind="purchase" order={o} />
    </div>
  );
}
