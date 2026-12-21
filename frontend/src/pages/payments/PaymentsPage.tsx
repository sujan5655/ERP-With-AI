import { Ban } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useCan } from "../../app/hooks";
import { PAYMENT_METHODS } from "../../components/orders";
import { Card, ConfirmDialog, Field, Input, PageHeader, Select, StatusBadge, Tabs, Textarea } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { date, money } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation } from "../../services/api";

function PaymentList({ kind }: { kind: "received" | "supplier" }) {
  const table = useTable(`payments/${kind}/`, { ordering: "-payment_date" });
  const can = useCan();
  const [voiding, setVoiding] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  const [post, { isLoading }] = useCreateMutation();
  const received = kind === "received";

  const columns: Column[] = [
    { key: "payment_number", header: "Receipt #", render: (r) => <span className="font-mono text-xs font-medium">{r.payment_number}</span> },
    { key: "payment_date", header: "Date", sortKey: "payment_date", render: (r) => date(r.payment_date) },
    { key: "party", header: received ? "Customer" : "Supplier", render: (r) => <span className="font-medium text-zinc-900">{received ? r.customer_name : r.supplier_name}</span> },
    {
      key: "doc",
      header: received ? "Invoice" : "Purchase order",
      render: (r) => (
        <Link className="font-mono text-xs text-brand-700 hover:underline" to={received ? `/sales/${r.sales_order}` : `/purchasing/${r.purchase_order}`}>
          {received ? r.invoice_number : r.order_number}
        </Link>
      ),
    },
    { key: "payment_method_display", header: "Method" },
    { key: "reference", header: "Reference", render: (r) => <span className="text-xs text-zinc-500">{r.reference || "—"}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "amount", header: "Amount", align: "right", sortKey: "amount", render: (r) => <span className={r.status === "VOID" ? "text-zinc-400 line-through" : "font-medium"}>{money(r.amount, false)}</span> },
    { key: "recorded_by_name", header: "By", render: (r) => <span className="text-xs text-zinc-500">{r.recorded_by_name}</span> },
  ];
  if (can.write("payments"))
    columns.push({
      key: "_v",
      header: "",
      render: (r) =>
        r.status === "COMPLETED" && (
          <button title="Void payment" className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600" onClick={() => { setReason(""); setVoiding(r); }}>
            <Ban className="size-3.5" />
          </button>
        ),
    });

  return (
    <Card>
      <Toolbar>
        <SearchBox value={table.search} onChange={table.setSearch} placeholder={received ? "Receipt #, invoice, customer…" : "Payment #, PO, supplier…"} />
        <Select className="w-auto" value={(table.filters.payment_method as string) ?? ""} onChange={(e) => table.setFilter("payment_method", e.target.value)}>
          <option value="">All methods</option>
          {PAYMENT_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select className="w-auto" value={(table.filters.status as string) ?? ""} onChange={(e) => table.setFilter("status", e.target.value)}>
          <option value="">All statuses</option>
          <option value="COMPLETED">Completed</option>
          <option value="VOID">Void</option>
        </Select>
        <Input type="date" className="w-auto" value={(table.filters.date_from as string) ?? ""} onChange={(e) => table.setFilter("date_from", e.target.value)} />
        <span className="text-xs text-zinc-400">to</span>
        <Input type="date" className="w-auto" value={(table.filters.date_to as string) ?? ""} onChange={(e) => table.setFilter("date_to", e.target.value)} />
      </Toolbar>
      <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} />
      <ConfirmDialog
        open={!!voiding}
        onClose={() => setVoiding(null)}
        title={`Void ${voiding?.payment_number}?`}
        message={<>The {money(voiding?.amount)} goes back onto the {received ? "invoice" : "bill"} balance. Use this for bounced cheques or entry mistakes.</>}
        danger
        confirmLabel="Void payment"
        loading={isLoading}
        onConfirm={async () => {
          try {
            await post({ path: `payments/${kind}/${voiding!.id}/void/`, body: { reason } }).unwrap();
            toast.success("Payment voided");
          } catch (e) {
            toast.error(errorMessage(e));
          }
          setVoiding(null);
        }}
      >
        <Field label="Reason" className="mt-3">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </Card>
  );
}

export default function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as "received" | "supplier") ?? "received";
  return (
    <div>
      <PageHeader title="Payments" description="Money in from customers and money out to suppliers. Record new payments from an invoice or purchase order." />
      <Tabs
        value={tab}
        onChange={(v) => setParams({ tab: v })}
        tabs={[
          { value: "received", label: "Received from customers" },
          { value: "supplier", label: "Paid to suppliers" },
        ]}
      />
      <PaymentList key={tab} kind={tab} />
    </div>
  );
}
