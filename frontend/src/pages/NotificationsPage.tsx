import { AlertTriangle, Bell, Clock, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, Card, PageHeader, Select } from "../components/ui";
import { DataTable, useTable, type Column } from "../components/ui/DataTable";
import { cn } from "../lib/cn";
import { timeAgo } from "../lib/format";
import { useCreateMutation, useRemoveMutation } from "../services/api";

export default function NotificationsPage() {
  const table = useTable("notifications/");
  const [post] = useCreateMutation();
  const [remove] = useRemoveMutation();
  const navigate = useNavigate();
  const columns: Column[] = [
    {
      key: "title",
      header: "Notification",
      render: (r) => (
        <div className="flex items-start gap-3">
          <span className={cn("mt-0.5 rounded-full p-1.5", r.notification_type === "LOW_STOCK" ? "bg-amber-50 text-amber-600" : r.notification_type === "OVERDUE" ? "bg-red-50 text-red-600" : "bg-zinc-100 text-zinc-500")}>
            {r.notification_type === "LOW_STOCK" ? <AlertTriangle className="size-3.5" /> : r.notification_type === "OVERDUE" ? <Clock className="size-3.5" /> : <Bell className="size-3.5" />}
          </span>
          <div>
            <div className={cn("text-sm", r.is_read ? "text-zinc-600" : "font-semibold text-zinc-900")}>{r.title}</div>
            <div className="text-xs text-zinc-500">{r.message}</div>
          </div>
        </div>
      ),
    },
    { key: "created_at", header: "When", render: (r) => <span className="text-xs whitespace-nowrap text-zinc-500">{timeAgo(r.created_at)}</span> },
    {
      key: "_",
      header: "",
      align: "right",
      render: (r) => (
        <button
          className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100"
          onClick={(e) => {
            e.stopPropagation();
            remove({ path: `notifications/${r.id}/` });
          }}
          aria-label="Delete"
        >
          <Trash2 className="size-3.5" />
        </button>
      ),
    },
  ];
  return (
    <div>
      <PageHeader title="Notifications" description="Low-stock and overdue-invoice alerts, checked automatically." actions={<Button variant="secondary" onClick={() => post({ path: "notifications/read-all/", body: {} })}>Mark all read</Button>} />
      <Card>
        <div className="flex gap-2 border-b border-zinc-100 px-4 py-3">
          <Select className="w-auto" value={(table.filters.is_read as string) ?? ""} onChange={(e) => table.setFilter("is_read", e.target.value)}>
            <option value="">All</option>
            <option value="false">Unread</option>
            <option value="true">Read</option>
          </Select>
          <Select className="w-auto" value={(table.filters.notification_type as string) ?? ""} onChange={(e) => table.setFilter("notification_type", e.target.value)}>
            <option value="">All types</option>
            <option value="LOW_STOCK">Low stock</option>
            <option value="OVERDUE">Overdue invoices</option>
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={table.rows}
          loading={table.isLoading}
          table={table}
          onRowClick={(r) => {
            if (!r.is_read) post({ path: `notifications/${r.id}/read/`, body: {} });
            if (r.link) navigate(r.link);
          }}
        />
      </Card>
    </div>
  );
}
