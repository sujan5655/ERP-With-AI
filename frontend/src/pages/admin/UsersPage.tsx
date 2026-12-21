import CrudPage, { activeBadge } from "../../components/CrudPage";
import { Badge } from "../../components/ui";
import type { Column } from "../../components/ui/DataTable";
import { timeAgo } from "../../lib/format";

const ROLES = [
  { value: "SUPER_ADMIN", label: "Super Admin" },
  { value: "COMPANY_ADMIN", label: "Company Admin" },
  { value: "BRANCH_MANAGER", label: "Branch Manager" },
  { value: "WAREHOUSE_MANAGER", label: "Warehouse Manager" },
  { value: "SALES_STAFF", label: "Sales Staff" },
  { value: "ACCOUNTANT", label: "Accountant" },
];
const roleTone = { SUPER_ADMIN: "violet", COMPANY_ADMIN: "violet", BRANCH_MANAGER: "blue", WAREHOUSE_MANAGER: "amber", SALES_STAFF: "brand", ACCOUNTANT: "gray" } as const;

const columns: Column[] = [
  {
    key: "full_name",
    header: "User",
    sortKey: "first_name",
    render: (r) => (
      <div>
        <div className="font-medium text-zinc-900">{r.full_name}</div>
        <div className="text-xs text-zinc-500">{r.email}</div>
      </div>
    ),
  },
  { key: "role", header: "Role", render: (r) => <Badge tone={roleTone[r.role as keyof typeof roleTone]}>{r.role_display}</Badge> },
  { key: "job_title", header: "Title", render: (r) => r.job_title || "—" },
  { key: "branch_name", header: "Branch / warehouse", render: (r) => [r.branch_name, r.warehouse_name].filter(Boolean).join(" · ") || "All" },
  { key: "last_login", header: "Last sign-in", sortKey: "last_login", render: (r) => (r.last_login ? timeAgo(r.last_login) : <span className="text-zinc-400">Never</span>) },
  { key: "is_active", header: "Status", render: activeBadge },
];

export default function UsersPage() {
  return (
    <CrudPage
      title="Users & roles"
      description="Staff accounts. A role decides which modules a user can view or change."
      noun="User"
      path="auth/users/"
      module="users"
      columns={columns}
      filters={[{ name: "role", label: "Roles", options: ROLES }, { name: "branch", label: "Branches", path: "company/branches/" }]}
      fields={[
        { name: "first_name", label: "First name", required: true },
        { name: "last_name", label: "Last name", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "phone", label: "Phone" },
        { name: "role", label: "Role", type: "select", options: ROLES, required: true, default: "SALES_STAFF" },
        { name: "job_title", label: "Job title" },
        { name: "branch", label: "Branch", type: "relation", path: "company/branches/" },
        { name: "warehouse", label: "Default warehouse", type: "relation", path: "warehouses/", hint: "Pre-selected on new sales and purchases" },
        { name: "password", label: "Password", type: "password", hint: "Leave blank to keep the current password when editing. Min. 8 characters." },
        { name: "is_active", label: "Active (can sign in)", type: "checkbox", default: true },
      ]}
    />
  );
}
