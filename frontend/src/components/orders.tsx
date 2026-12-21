import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "../lib/cn";
import { money, num, today, toNumber } from "../lib/format";
import type { Row } from "../lib/types";
import { errorMessage, useCreateMutation, useListQuery } from "../services/api";
import { Button, Field, Input, Modal, Select, Textarea } from "./ui";
import { Lookup } from "./ui/Lookup";

export interface Line {
  key: string;
  product: number | null;
  product_name?: string;
  sku?: string;
  unit?: string;
  quantity: string;
  price: string; // unit_price for sales, unit_cost for purchases
  discount_percent: string;
  tax_rate: string;
}

let counter = 0;
export const newLine = (): Line => ({
  key: `l${++counter}`,
  product: null,
  quantity: "1",
  price: "",
  discount_percent: "0",
  tax_rate: "13",
});

export function lineTotals(lines: Line[], withDiscount: boolean) {
  let gross = 0,
    discount = 0,
    tax = 0;
  for (const l of lines) {
    const g = toNumber(l.quantity) * toNumber(l.price);
    const d = withDiscount ? (g * toNumber(l.discount_percent)) / 100 : 0;
    gross += g;
    discount += d;
    tax += ((g - d) * toNumber(l.tax_rate)) / 100;
  }
  return { gross, discount, tax, total: gross - discount + tax };
}

export function LineItemsEditor({
  kind,
  lines,
  setLines,
  warehouse,
}: {
  kind: "sales" | "purchase";
  lines: Line[];
  setLines: (l: Line[]) => void;
  warehouse?: string | number;
}) {
  const sales = kind === "sales";
  const { data: stock } = useListQuery(
    { path: "inventory/stock/", params: { warehouse: warehouse ?? undefined, page_size: 500 } },
    { skip: !warehouse },
  );
  const onHand = useMemo(() => {
    const m = new Map<number, number>();
    stock?.results.forEach((r) => m.set(r.product as number, toNumber(r.quantity)));
    return m;
  }, [stock]);

  const update = (key: string, patch: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const totals = lineTotals(lines, sales);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
              <th className="w-[38%] py-2 pr-2 text-left">Product</th>
              <th className="w-24 px-2 py-2 text-right">Qty</th>
              <th className="w-32 px-2 py-2 text-right">{sales ? "Unit price" : "Unit cost"}</th>
              {sales && <th className="w-20 px-2 py-2 text-right">Disc %</th>}
              <th className="w-20 px-2 py-2 text-right">VAT %</th>
              <th className="w-32 px-2 py-2 text-right">Amount</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {lines.map((l) => {
              const g = toNumber(l.quantity) * toNumber(l.price);
              const net = sales ? g - (g * toNumber(l.discount_percent)) / 100 : g;
              const avail = l.product ? onHand.get(l.product) ?? 0 : null;
              const short = sales && warehouse && avail !== null && toNumber(l.quantity) > avail;
              return (
                <tr key={l.key} className="align-top">
                  <td className="py-2 pr-2">
                    <Lookup
                      path="catalog/products/"
                      params={{ is_active: true }}
                      value={l.product}
                      selectedLabel={l.product_name}
                      placeholder="Search product…"
                      onChange={(id, r) =>
                        update(l.key, {
                          product: id,
                          product_name: r?.name,
                          sku: r?.sku,
                          unit: r?.unit,
                          price: String(sales ? r?.selling_price : r?.cost_price),
                          tax_rate: String(toNumber(r?.tax_rate)),
                        })
                      }
                      sublabel={(r) => `${r.sku} · ${money(sales ? r.selling_price : r.cost_price)} · ${num(r.stock_on_hand)} in stock`}
                    />
                    {sales && warehouse && l.product && (
                      <p className={cn("mt-1 text-xs", short ? "text-red-600" : "text-zinc-500")}>
                        {num(avail)} {l.unit ?? ""} available in this warehouse
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <Input type="number" min="0" step="any" className={cn("text-right", short && "border-red-400")} value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <Input type="number" min="0" step="any" className="text-right" value={l.price} onChange={(e) => update(l.key, { price: e.target.value })} />
                  </td>
                  {sales && (
                    <td className="px-2 py-2">
                      <Input type="number" min="0" max="100" step="any" className="text-right" value={l.discount_percent} onChange={(e) => update(l.key, { discount_percent: e.target.value })} />
                    </td>
                  )}
                  <td className="px-2 py-2">
                    <Input type="number" min="0" step="any" className="text-right" value={l.tax_rate} onChange={(e) => update(l.key, { tax_rate: e.target.value })} />
                  </td>
                  <td className="tabular px-2 py-2 pt-4 text-right font-medium">{money(net, false)}</td>
                  <td className="py-2 pt-3">
                    <button
                      type="button"
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      disabled={lines.length === 1}
                      onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                      aria-label="Remove line"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <Button type="button" variant="subtle" size="sm" icon={<Plus className="size-4" />} onClick={() => setLines([...lines, newLine()])}>
          Add line
        </Button>
        <Totals
          rows={[
            ["Subtotal", money(totals.gross)],
            ...(sales && totals.discount ? ([["Discount", `− ${money(totals.discount)}`]] as [string, string][]) : []),
            ["VAT", money(totals.tax)],
          ]}
          total={money(totals.total)}
        />
      </div>
    </div>
  );
}

export function Totals({ rows, total, extra }: { rows: [string, ReactNode][]; total: ReactNode; extra?: [string, ReactNode][] }) {
  return (
    <dl className="tabular w-full max-w-xs space-y-1 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between text-zinc-600">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
      <div className="flex justify-between border-t border-zinc-200 pt-1.5 text-base font-semibold text-zinc-900">
        <dt>Total</dt>
        <dd>{total}</dd>
      </div>
      {extra?.map(([k, v]) => (
        <div key={k} className="flex justify-between text-zinc-600">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const PAYMENT_METHODS = [
  ["CASH", "Cash"],
  ["BANK_TRANSFER", "Bank transfer"],
  ["CARD", "Card"],
  ["CHEQUE", "Cheque"],
  ["ESEWA", "eSewa"],
  ["KHALTI", "Khalti"],
  ["FONEPAY", "Fonepay QR"],
  ["OTHER", "Other"],
];

export function PaymentModal({
  open,
  onClose,
  kind,
  order,
}: {
  open: boolean;
  onClose: () => void;
  kind: "sales" | "purchase";
  order: Row;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [create, { isLoading }] = useCreateMutation();

  useEffect(() => {
    if (open) {
      setAmount(String(toNumber(order.balance_due)));
      setMethod(kind === "sales" ? "CASH" : "BANK_TRANSFER");
      setDate(today());
      setReference("");
      setNotes("");
    }
  }, [open, order, kind]);

  const submit = async () => {
    try {
      const r = await create({
        path: kind === "sales" ? "payments/received/" : "payments/supplier/",
        body: {
          [kind === "sales" ? "sales_order" : "purchase_order"]: order.id,
          amount,
          payment_method: method,
          payment_date: date,
          reference,
          notes,
        },
      }).unwrap();
      toast.success(`${r.payment_number} recorded`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === "sales" ? "Record customer payment" : "Record supplier payment"}
      description={`${kind === "sales" ? order.invoice_number : order.order_number} · balance due ${money(order.balance_due)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} loading={isLoading} disabled={!amount || toNumber(amount) <= 0 || toNumber(amount) > toNumber(order.balance_due)}>Record payment</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Amount" required error={toNumber(amount) > toNumber(order.balance_due) ? `Cannot exceed balance due (${money(order.balance_due)})` : undefined}>
          <Input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} invalid={toNumber(amount) > toNumber(order.balance_due)} />
        </Field>
        <Field label="Date" required>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Method" required>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {PAYMENT_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Reference" hint="Cheque no., transaction ID…">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}
