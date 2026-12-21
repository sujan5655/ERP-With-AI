import { useState } from "react";
import CrudPage, { activeBadge } from "../../components/CrudPage";
import { PageHeader, Tabs } from "../../components/ui";

export default function CategoriesBrandsPage() {
  const [tab, setTab] = useState<"categories" | "brands">("categories");
  const cols = [
    { key: "name", header: "Name", sortKey: "name", render: (r: Record<string, string>) => <span className="font-medium text-zinc-900">{r.name}</span> },
    { key: "description", header: "Description", render: (r: Record<string, string>) => <span className="text-zinc-500">{r.description || "—"}</span> },
    { key: "product_count", header: "Products", align: "right" as const },
    { key: "is_active", header: "Status", render: activeBadge },
  ];
  const fields = [
    { name: "name", label: "Name", required: true, span: 2 as const },
    { name: "description", label: "Description", type: "textarea" as const },
    { name: "is_active", label: "Active", type: "checkbox" as const, default: true },
  ];
  return (
    <div>
      <PageHeader title="Categories & brands" description="Organise the catalog for reporting and search." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "categories", label: "Categories" },
          { value: "brands", label: "Brands" },
        ]}
      />
      {tab === "categories" ? (
        <CrudPage embedded title="Categories" noun="Category" path="catalog/categories/" module="catalog" columns={cols} fields={fields} />
      ) : (
        <CrudPage embedded title="Brands" noun="Brand" path="catalog/brands/" module="catalog" columns={cols} fields={fields} />
      )}
    </div>
  );
}
