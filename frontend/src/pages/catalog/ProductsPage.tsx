import CrudPage, { activeBadge, type FormField } from "../../components/CrudPage";
import { Badge } from "../../components/ui";
import type { Column } from "../../components/ui/DataTable";
import { money, num, toNumber } from "../../lib/format";

const UNITS = ["piece", "box", "kg", "litre", "pack", "set"].map((u) => ({ value: u, label: u[0].toUpperCase() + u.slice(1) }));

const columns: Column[] = [
  {
    key: "name",
    header: "Product",
    sortKey: "name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.name}</div>
        <div className="text-xs text-zinc-500">
          {r.sku} · {r.brand_name ?? "No brand"}
        </div>
      </div>
    ),
  },
  { key: "category_name", header: "Category" },
  { key: "cost_price", header: "Cost", align: "right", sortKey: "cost_price", render: (r) => money(r.cost_price, false) },
  { key: "selling_price", header: "Price", align: "right", sortKey: "selling_price", render: (r) => money(r.selling_price, false) },
  {
    key: "margin_percent",
    header: "Margin",
    align: "right",
    render: (r) => <span className={toNumber(r.margin_percent) < 10 ? "text-amber-700" : ""}>{r.margin_percent}%</span>,
  },
  {
    key: "stock_on_hand",
    header: "On hand",
    align: "right",
    sortKey: "stock_on_hand",
    render: (r) => (
      <Badge tone={toNumber(r.stock_on_hand) === 0 ? "red" : toNumber(r.stock_on_hand) <= r.reorder_level ? "amber" : "gray"}>
        {num(r.stock_on_hand)} {r.unit}
      </Badge>
    ),
  },
  { key: "preferred_supplier_name", header: "Supplier", render: (r) => r.preferred_supplier_name ?? "—" },
  { key: "is_active", header: "Status", render: activeBadge },
];

const fields: FormField[] = [
  { name: "name", label: "Product name", required: true, span: 2 },
  { name: "sku", label: "SKU", required: true, hint: "Unique stock-keeping code" },
  { name: "barcode", label: "Barcode" },
  { name: "category", label: "Category", type: "relation", path: "catalog/categories/", required: true },
  { name: "brand", label: "Brand", type: "relation", path: "catalog/brands/" },
  { name: "cost_price", label: "Standard cost (NPR)", type: "number", required: true },
  { name: "selling_price", label: "Selling price (NPR)", type: "number", required: true },
  { name: "tax_rate", label: "VAT %", type: "number", default: "13" },
  { name: "unit", label: "Unit", type: "select", options: UNITS, required: true, default: "piece" },
  { name: "reorder_level", label: "Default reorder level", type: "number", default: "10", hint: "Applied to new warehouses" },
  { name: "preferred_supplier", label: "Preferred supplier", type: "relation", path: "suppliers/", hint: "Used for automatic reorders" },
  { name: "description", label: "Description", type: "textarea" },
  { name: "is_active", label: "Active (available for sale and purchase)", type: "checkbox", default: true },
];

export default function ProductsPage() {
  return (
    <CrudPage
      title="Products"
      description="Your catalog with costs, prices, margins and stock across all warehouses."
      noun="Product"
      path="catalog/products/"
      module="catalog"
      columns={columns}
      fields={fields}
      searchPlaceholder="Search name, SKU or barcode…"
      filters={[
        { name: "category", label: "Categories", path: "catalog/categories/" },
        { name: "brand", label: "Brands", path: "catalog/brands/" },
        { name: "is_active", label: "Statuses", options: [{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }] },
      ]}
    />
  );
}
