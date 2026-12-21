import CrudPage, { activeBadge } from "../../components/CrudPage";
import { Badge } from "../../components/ui";
import type { Column } from "../../components/ui/DataTable";
import { money, toNumber } from "../../lib/format";

const TYPES = [
  { value: "RETAIL", label: "Retail" },
  { value: "WHOLESALE", label: "Wholesale" },
  { value: "CORPORATE", label: "Corporate" },
];

const columns: Column[] = [
  {
    key: "name",
    header: "Customer",
    sortKey: "name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.name}</div>
        <div className="text-xs text-zinc-500">
          {r.code}
          {r.phone ? ` · ${r.phone}` : ""}
        </div>
      </div>
    ),
  },
  { key: "customer_type", header: "Type", render: (r) => <Badge tone={r.customer_type === "RETAIL" ? "gray" : "blue"}>{r.customer_type.toLowerCase()}</Badge> },
  { key: "order_count", header: "Invoices", align: "right" },
  { key: "total_sales", header: "Lifetime sales", align: "right", sortKey: "total_sales", render: (r) => money(r.total_sales) },
  {
    key: "outstanding_balance",
    header: "Balance due",
    align: "right",
    sortKey: "outstanding_balance",
    render: (r) => <span className={toNumber(r.outstanding_balance) > 0 ? "font-medium text-zinc-900" : "text-zinc-400"}>{money(r.outstanding_balance)}</span>,
  },
  {
    key: "credit_limit",
    header: "Credit limit",
    align: "right",
    render: (r) => {
      const limit = toNumber(r.credit_limit);
      if (!limit) return <span className="text-zinc-400">Cash</span>;
      const used = toNumber(r.outstanding_balance) / limit;
      return <span className={used > 0.9 ? "text-red-600" : used > 0.7 ? "text-amber-700" : ""}>{money(limit, false)}</span>;
    },
  },
  { key: "is_active", header: "Status", render: activeBadge },
];

export default function CustomersPage() {
  return (
    <CrudPage
      title="Customers"
      description="Retail, wholesale and corporate accounts with credit limits and balances."
      noun="Customer"
      path="customers/"
      module="customers"
      columns={columns}
      ordering="-outstanding_balance"
      filters={[{ name: "customer_type", label: "Types", options: TYPES }]}
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "code", label: "Customer code", required: true, hint: "e.g. CUST-0042" },
        { name: "customer_type", label: "Type", type: "select", options: TYPES, required: true, default: "RETAIL" },
        { name: "tax_number", label: "PAN / VAT number" },
        { name: "phone", label: "Phone" },
        { name: "email", label: "Email", type: "email" },
        { name: "credit_limit", label: "Credit limit (NPR)", type: "number", default: "0", hint: "0 = cash customer, no credit check" },
        { name: "payment_terms_days", label: "Payment terms (days)", type: "number", default: "0" },
        { name: "address", label: "Address", type: "textarea" },
        { name: "notes", label: "Notes", type: "textarea" },
        { name: "is_active", label: "Active", type: "checkbox", default: true },
      ]}
    />
  );
}
