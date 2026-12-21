import { useState } from "react";
import CrudPage, { activeBadge } from "../../components/CrudPage";
import { PageHeader, Tabs } from "../../components/ui";
import type { Column } from "../../components/ui/DataTable";
import { money, num } from "../../lib/format";

const warehouseCols: Column[] = [
  {
    key: "name",
    header: "Warehouse",
    sortKey: "name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.name}</div>
        <div className="text-xs text-zinc-500">{r.code}</div>
      </div>
    ),
  },
  { key: "branch_name", header: "Branch" },
  { key: "manager_name", header: "Manager", render: (r) => r.manager_name || "—" },
  { key: "sku_count", header: "SKUs in stock", align: "right" },
  { key: "total_units", header: "Units", align: "right", render: (r) => num(r.total_units) },
  {
    key: "capacity",
    header: "Utilisation",
    align: "right",
    render: (r) => (r.capacity ? `${Math.round((Number(r.total_units) / Number(r.capacity)) * 100)}%` : "—"),
  },
  { key: "stock_value", header: "Stock value", align: "right", render: (r) => money(r.stock_value) },
  { key: "is_active", header: "Status", render: activeBadge },
];

const branchCols: Column[] = [
  {
    key: "name",
    header: "Branch",
    sortKey: "name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.name}</div>
        <div className="text-xs text-zinc-500">{r.code}</div>
      </div>
    ),
  },
  { key: "address", header: "Address", render: (r) => r.address || "—" },
  { key: "phone", header: "Phone", render: (r) => r.phone || "—" },
  { key: "warehouse_count", header: "Warehouses", align: "right" },
  { key: "employee_count", header: "Staff", align: "right" },
  { key: "is_active", header: "Status", render: activeBadge },
];

export default function LocationsPage() {
  const [tab, setTab] = useState<"warehouses" | "branches">("warehouses");
  return (
    <div>
      <PageHeader title="Branches & warehouses" description="Where you sell and where you keep stock." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "warehouses", label: "Warehouses" }, { value: "branches", label: "Branches" }]} />
      {tab === "warehouses" ? (
        <CrudPage
          embedded
          title="Warehouses"
          noun="Warehouse"
          path="warehouses/"
          module="warehouses"
          columns={warehouseCols}
          filters={[{ name: "branch", label: "Branches", path: "company/branches/" }]}
          fields={[
            { name: "name", label: "Name", required: true },
            { name: "code", label: "Code", required: true, hint: "e.g. WH-KTM-01" },
            { name: "branch", label: "Branch", type: "relation", path: "company/branches/", required: true },
            { name: "manager_name", label: "Manager" },
            { name: "phone", label: "Phone" },
            { name: "capacity", label: "Capacity (units)", type: "number" },
            { name: "address", label: "Address", type: "textarea" },
            { name: "is_active", label: "Active", type: "checkbox", default: true },
          ]}
        />
      ) : (
        <CrudPage
          embedded
          title="Branches"
          noun="Branch"
          path="company/branches/"
          module="warehouses"
          columns={branchCols}
          fields={[
            { name: "name", label: "Name", required: true },
            { name: "code", label: "Code", required: true },
            { name: "phone", label: "Phone" },
            { name: "email", label: "Email", type: "email" },
            { name: "address", label: "Address", type: "textarea" },
            { name: "is_active", label: "Active", type: "checkbox", default: true },
          ]}
        />
      )}
    </div>
  );
}
