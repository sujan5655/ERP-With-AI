import { ArrowLeft, Ban, FileCheck2, Pencil, Printer, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useCan } from "../../app/hooks";
import { DocumentView, ItemsTable } from "../../components/DocumentView";
import { PaymentModal, Totals } from "../../components/orders";
import { Button, Card, CardHeader, ConfirmDialog, Field, PageHeader, PageLoader, StatusBadge, Textarea } from "../../components/ui";
import { date, dateTime, money, num, pct, today, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation, useGetQuery, useRemoveMutation } from "../../services/api";

export default function SalesOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const can = useCan();
  const { data: o, isLoading } = useGetQuery({ path: `sales/orders/${id}/` });
  const [post, { isLoading: posting }] = useCreateMutation();
  const [remove] = useRemoveMutation();
  const [dialog, setDialog] = useState<"" | "confirm" | "cancel" | "delete" | "pay">("");
  const [reason, setReason] = useState("");

  if (isLoading || !o) return <PageLoader />;
  const writable = can.write("sales");
  const draft = o.status === "DRAFT";
  const invoiced = o.status === "CONFIRMED";
  const overdue = invoiced && toNumber(o.balance_due) > 0 && o.due_date && o.due_date < today();
  const items = o.items as Row[];

  const act = async (path: string, ok: string, body: Row = {}) => {
    try {
      await post({ path: `sales/orders/${id}/${path}/`, body }).unwrap();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setDialog("");
  };

  return (
    <div>
      <PageHeader
        back={
          <Link to="/sales" className="mb-1 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 no-print">
            <ArrowLeft className="size-3" /> Sales
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            {o.invoice_number ?? o.order_number}
            <StatusBadge status={o.status} label={o.status_display} />
            {invoiced && (overdue ? <StatusBadge status="OVERDUE" /> : <StatusBadge status={o.payment_status} />)}
          </span>
        }
        description={`${o.customer_name} · ${o.branch_name} · created by ${o.created_by_name ?? "—"} on ${dateTime(o.created_at)}`}
        actions={
          <>
            {draft && writable && (
              <>
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setDialog("delete")}>Delete</Button>
                <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => navigate(`/sales/${id}/edit`)}>Edit</Button>
                <Button icon={<FileCheck2 className="size-4" />} onClick={() => setDialog("confirm")}>Issue invoice</Button>
              </>
            )}
            {invoiced && writable && toNumber(o.amount_paid) === 0 && (
              <Button variant="ghost" icon={<Ban className="size-4" />} onClick={() => setDialog("cancel")}>Cancel invoice</Button>
            )}
            {invoiced && toNumber(o.balance_due) > 0 && can.write("payments") && (
              <Button icon={<Wallet className="size-4" />} onClick={() => setDialog("pay")}>Record payment</Button>
            )}
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_300px]">
        <DocumentView
          title={invoiced ? "Tax invoice" : draft ? "Quotation" : "Cancelled invoice"}
          number={o.invoice_number ?? o.order_number}
          watermark={o.status === "CANCELLED" ? "Cancelled" : draft ? "Draft" : toNumber(o.balance_due) <= 0 ? "Paid" : undefined}
          meta={[
            ["Date", date(o.order_date)],
            ...(invoiced ? ([["Due", date(o.due_date)]] as [string, string][]) : []),
            ["Order ref", o.order_number],
            ["Warehouse", o.warehouse_name],
          ]}
          partyLabel="Bill to"
          party={o.customer_detail}
          footer={o.notes ? <p className="whitespace-pre-line">{o.notes}</p> : undefined}
        >
          <ItemsTable
            head={[{ label: "#" }, { label: "Item" }, { label: "Qty", right: true }, { label: "Rate", right: true }, { label: "Disc", right: true }, { label: "VAT", right: true }, { label: "Amount", right: true }]}
            rows={items.map((i, n) => [
              n + 1,
              <div><div className="font-medium text-zinc-900">{i.product_name}</div><div className="text-xs text-zinc-500">{i.sku}</div></div>,
              `${num(i.quantity)} ${i.unit}`,
              money(i.unit_price, false),
              toNumber(i.discount_percent) ? `${num(i.discount_percent)}%` : "—",
              `${num(i.tax_rate)}%`,
              money(toNumber(i.gross_amount) - toNumber(i.discount_amount), false),
            ])}
          />
          <div className="mt-4 flex justify-end">
            <Totals
              rows={[
                ["Subtotal", money(o.subtotal)],
                ...(toNumber(o.discount_total) ? ([["Discount", `− ${money(o.discount_total)}`]] as [string, string][]) : []),
                ["Taxable amount", money(toNumber(o.subtotal) - toNumber(o.discount_total))],
                ["VAT", money(o.tax_total)],
              ]}
              total={money(o.grand_total)}
              extra={invoiced ? [["Paid", money(o.amount_paid)], ["Balance due", <b>{money(o.balance_due)}</b>]] : undefined}
            />
          </div>
        </DocumentView>

        <div className="space-y-4 no-print">
          <Card>
            <CardHeader title="Payments" />
            {(o.payments as Row[]).length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">{invoiced ? "No payments yet." : "Issue the invoice to receive payments."}</p>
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
          {can.read("reports") && invoiced && (
            <Card className="p-4">
              <p className="text-xs font-medium text-zinc-500">Profitability</p>
              <div className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-zinc-500">Net sales</span><span>{money(toNumber(o.subtotal) - toNumber(o.discount_total))}</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">Cost of goods</span><span>{money(o.cost_total)}</span></div>
                <div className="flex justify-between font-semibold"><span>Gross profit</span><span className="text-emerald-700">{money(o.gross_profit)}</span></div>
                <div className="text-right text-xs text-zinc-500">
                  {pct((toNumber(o.gross_profit) / Math.max(1, toNumber(o.subtotal) - toNumber(o.discount_total))) * 100)} margin
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={dialog === "confirm"}
        onClose={() => setDialog("")}
        title="Issue tax invoice?"
        message={<>This deducts {items.length} line(s) from <b>{o.warehouse_name}</b> and locks prices. The invoice total is <b>{money(o.grand_total)}</b>.</>}
        confirmLabel="Issue invoice"
        loading={posting}
        onConfirm={() => act("confirm", "Invoice issued")}
      />
      <ConfirmDialog
        open={dialog === "cancel"}
        onClose={() => setDialog("")}
        title="Cancel this invoice?"
        message="Items go back into stock at their original cost. This can't be undone."
        confirmLabel="Cancel invoice"
        danger
        loading={posting}
        onConfirm={() => act("cancel", "Invoice cancelled", { reason })}
      >
        <Field label="Reason" className="mt-3">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "delete"}
        onClose={() => setDialog("")}
        title="Delete draft?"
        message="The quotation will be permanently deleted."
        danger
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await remove({ path: `sales/orders/${id}/` }).unwrap();
            toast.success("Draft deleted");
            navigate("/sales");
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
      <PaymentModal open={dialog === "pay"} onClose={() => setDialog("")} kind="sales" order={o} />
    </div>
  );
}
