import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, Search } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import type { Row } from "../../lib/types";
import { useListQuery } from "../../services/api";
import { Input, Spinner } from "./index";

export interface Column<T = Row> {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  sortKey?: string;
  className?: string;
}

type Filters = Record<string, string | number | boolean | undefined>;

/** Paging, search, ordering and filters for any list endpoint. */
export function useTable(path: string, opts: { pageSize?: number; ordering?: string; filters?: Filters } = {}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [ordering, setOrdering] = useState(opts.ordering ?? "");
  const [filters, setFiltersState] = useState<Filters>(opts.filters ?? {});
  const pageSize = opts.pageSize ?? 20;

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const query = useListQuery({
    path,
    params: { page, page_size: pageSize, search: debounced, ordering, ...filters },
  });

  const setFilter = (key: string, value: string | number | boolean | undefined) => {
    setFiltersState((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  return {
    ...query,
    rows: query.data?.results ?? [],
    count: query.data?.count ?? 0,
    page,
    setPage,
    pageSize,
    search,
    setSearch,
    ordering,
    setOrdering,
    filters,
    setFilter,
  };
}

export type TableState = ReturnType<typeof useTable>;

export function SearchBox({ value, onChange, placeholder = "Search…" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-zinc-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-8" />
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-4 py-3">{children}</div>;
}

export function DataTable<T extends Row>({
  columns,
  rows,
  loading,
  fetching,
  onRowClick,
  empty = "No records found",
  table,
  footer,
  dense,
}: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  fetching?: boolean;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  table?: Pick<TableState, "page" | "setPage" | "pageSize" | "count" | "ordering" | "setOrdering">;
  footer?: ReactNode;
  dense?: boolean;
}) {
  const pages = table ? Math.max(1, Math.ceil(table.count / table.pageSize)) : 1;
  const range = useMemo(() => {
    if (!table || !table.count) return "";
    const start = (table.page - 1) * table.pageSize + 1;
    return `${start}–${Math.min(table.page * table.pageSize, table.count)} of ${table.count.toLocaleString()}`;
  }, [table]);

  const toggleSort = (key?: string) => {
    if (!table || !key) return;
    table.setOrdering(table.ordering === key ? `-${key}` : table.ordering === `-${key}` ? "" : key);
  };

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50/70">
              {columns.map((c) => {
                const active = table && c.sortKey && table.ordering.replace("-", "") === c.sortKey;
                return (
                  <th
                    key={c.key}
                    onClick={() => toggleSort(c.sortKey)}
                    className={cn(
                      "px-4 py-2.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase whitespace-nowrap",
                      c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left",
                      c.sortKey && table && "cursor-pointer select-none hover:text-zinc-800",
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      {c.header}
                      {active &&
                        (table!.ordering.startsWith("-") ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={cn("divide-y divide-zinc-100", fetching && !loading && "opacity-60")}>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="py-16 text-center">
                  <Spinner className="mx-auto" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="flex flex-col items-center py-14 text-sm text-zinc-500">
                    <Inbox className="mb-2 size-8 text-zinc-300" />
                    {empty}
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={(row.id as number) ?? i}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn("transition-colors", onRowClick && "cursor-pointer hover:bg-brand-50/40")}
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={cn(
                        "px-4 text-zinc-700",
                        dense ? "py-2" : "py-2.5",
                        c.align === "right" ? "tabular text-right" : c.align === "center" ? "text-center" : "text-left",
                        c.className,
                      )}
                    >
                      {c.render ? c.render(row) : ((row[c.key] as ReactNode) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {footer}
        </table>
      </div>
      {table && table.count > table.pageSize && (
        <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-2.5 text-xs text-zinc-500">
          <span>{range}</span>
          <div className="flex items-center gap-1">
            <button
              className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30"
              disabled={table.page <= 1}
              onClick={() => table.setPage(table.page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2">
              Page {table.page} of {pages}
            </span>
            <button
              className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30"
              disabled={table.page >= pages}
              onClick={() => table.setPage(table.page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
