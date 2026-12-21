import { useState } from "react";
import { Badge, Card, Input, Modal, PageHeader, Select } from "../../components/ui";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "../../components/ui/DataTable";
import { dateTime } from "../../lib/format";
import type { Row } from "../../lib/types";

const ACTIONS = ["CREATE", "UPDATE", "DELETE", "STATUS", "LOGIN", "LOGOUT"];
const tone = { CREATE: "green", UPDATE: "blue", DELETE: "red", STATUS: "violet", LOGIN: "gray", LOGOUT: "gray" } as const;

const columns: Column[] = [
  { key: "created_at", header: "When", sortKey: "created_at", render: (r) => <span className="whitespace-nowrap">{dateTime(r.created_at)}</span> },
  { key: "user_name", header: "User", render: (r) => <div><div className="font-medium text-zinc-900">{r.user_name}</div><div className="text-xs text-zinc-500">{r.ip_address}</div></div> },
  { key: "action", header: "Action", render: (r) => <Badge tone={tone[r.action as keyof typeof tone] ?? "gray"}>{r.action.toLowerCase()}</Badge> },
  { key: "model_name", header: "Record" },
  { key: "description", header: "Description", render: (r) => <span className="line-clamp-1">{r.description}</span> },
];

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

export default function AuditLogPage() {
  const table = useTable("audit-logs/", { pageSize: 30 });
  const [open, setOpen] = useState<Row | null>(null);
  const keys = open ? Array.from(new Set([...Object.keys(open.old_values ?? {}), ...Object.keys(open.new_values ?? {})])) : [];
  return (
    <div>
      <PageHeader title="Audit log" description="Who changed what and when — every create, update, delete, status change and sign-in." />
      <Card>
        <Toolbar>
          <SearchBox value={table.search} onChange={table.setSearch} placeholder="Description, record, user…" />
          <Select className="w-auto" value={(table.filters.action as string) ?? ""} onChange={(e) => table.setFilter("action", e.target.value)}>
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a.toLowerCase()}</option>)}
          </Select>
          <Input type="date" className="w-auto" value={(table.filters.created_at__date__gte as string) ?? ""} onChange={(e) => table.setFilter("created_at__date__gte", e.target.value)} />
          <span className="text-xs text-zinc-400">to</span>
          <Input type="date" className="w-auto" value={(table.filters.created_at__date__lte as string) ?? ""} onChange={(e) => table.setFilter("created_at__date__lte", e.target.value)} />
        </Toolbar>
        <DataTable columns={columns} rows={table.rows} loading={table.isLoading} fetching={table.isFetching} table={table} onRowClick={setOpen} dense />
      </Card>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.description} description={`${open?.user_name} · ${dateTime(open?.created_at)} · ${open?.model_name} #${open?.object_id}`} size="lg">
        {keys.length === 0 ? (
          <p className="text-sm text-zinc-500">No field changes recorded for this event.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                <th className="py-1.5 text-left">Field</th>
                <th className="py-1.5 text-left">Before</th>
                <th className="py-1.5 text-left">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {keys.map((k) => (
                <tr key={k} className="align-top">
                  <td className="py-1.5 pr-3 font-mono text-xs text-zinc-600">{k}</td>
                  <td className="py-1.5 pr-3 break-all text-red-700">{show(open?.old_values?.[k])}</td>
                  <td className="py-1.5 break-all text-emerald-700">{show(open?.new_values?.[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
    </div>
  );
}
