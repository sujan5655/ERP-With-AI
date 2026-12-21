import CrudPage, { activeBadge } from "../../components/CrudPage";
import type { Column } from "../../components/ui/DataTable";
import { money, toNumber } from "../../lib/format";

const columns: Column[] = [
  {
    key: "name",
    header: "Supplier",
    sortKey: "name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.name}</div>
        <div className="text-xs text-zinc-500">{r.code}</div>
      </div>
    ),
  },
  {
    key: "contact_person",
    header: "Contact",
    render: (r) => (
      <div>
        <div>{r.contact_person || "—"}</div>
        <div className="text-xs text-zinc-500">{r.phone}</div>
      </div>
    ),
  },
  { key: "payment_terms_days", header: "Terms", render: (r) => `${r.payment_terms_days} days` },
  { key: "open_orders", header: "Open POs", align: "right" },
  { key: "total_purchased", header: "Total purchased", align: "right", sortKey: "total_purchased", render: (r) => money(r.total_purchased) },
  {
    key: "outstanding_balance",
    header: "We owe",
    align: "right",
    sortKey: "outstanding_balance",
    render: (r) => <span className={toNumber(r.outstanding_balance) > 0 ? "font-medium" : "text-zinc-400"}>{money(r.outstanding_balance)}</span>,
  },
  { key: "is_active", header: "Status", render: activeBadge },
];

export default function SuppliersPage() {
  return (
    <CrudPage
      title="Suppliers"
      description="Vendors, payment terms and what you owe them."
      noun="Supplier"
      path="suppliers/"
      module="suppliers"
      columns={columns}
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "code", label: "Supplier code", required: true },
        { name: "contact_person", label: "Contact person" },
        { name: "phone", label: "Phone" },
        { name: "email", label: "Email", type: "email" },
        { name: "tax_number", label: "PAN / VAT number" },
        { name: "payment_terms_days", label: "Payment terms (days)", type: "number", default: "30" },
        { name: "address", label: "Address", type: "textarea" },
        { name: "notes", label: "Notes", type: "textarea" },
        { name: "is_active", label: "Active", type: "checkbox", default: true },
      ]}
    />
  );
}
