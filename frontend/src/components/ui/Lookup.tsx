import { ChevronsUpDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import type { Row } from "../../lib/types";
import { useListQuery } from "../../services/api";
import { Select } from "./index";

/** Searchable picker backed by a list endpoint (products, customers, suppliers…). */
export function Lookup({
  path,
  value,
  onChange,
  label = (r) => r.name,
  sublabel,
  placeholder = "Search…",
  params,
  invalid,
  disabled,
  selectedLabel,
}: {
  path: string;
  value: number | null | undefined;
  onChange: (id: number | null, row: Row | null) => void;
  label?: (r: Row) => string;
  sublabel?: (r: Row) => ReactNode;
  placeholder?: string;
  params?: Record<string, string | number | boolean>;
  invalid?: boolean;
  disabled?: boolean;
  selectedLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const [picked, setPicked] = useState<Row | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(term), 200);
    return () => clearTimeout(t);
  }, [term]);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const { data, isFetching } = useListQuery(
    { path, params: { search: debounced, page_size: 15, ...params } },
    { skip: !open },
  );
  const current = picked && picked.id === value ? label(picked) : selectedLabel;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-9 w-full items-center justify-between rounded-md border border-zinc-300 bg-white px-3 text-left text-sm shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none disabled:bg-zinc-100",
          invalid && "border-red-400",
        )}
      >
        <span className={cn("truncate", !value && "text-zinc-400")}>{value ? current ?? `#${value}` : placeholder}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-zinc-400" />
      </button>
      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-64 rounded-md border border-zinc-200 bg-white shadow-lg">
          <input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder={placeholder}
            className="w-full border-b border-zinc-100 px-3 py-2 text-sm outline-none"
          />
          <ul className="max-h-64 overflow-y-auto py-1 text-sm">
            {isFetching && !data && <li className="px-3 py-2 text-zinc-400">Loading…</li>}
            {data?.results.length === 0 && <li className="px-3 py-2 text-zinc-400">No matches</li>}
            {data?.results.map((r) => (
              <li key={r.id as number}>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(r);
                    onChange(r.id as number, r);
                    setOpen(false);
                    setTerm("");
                  }}
                  className={cn("block w-full px-3 py-1.5 text-left hover:bg-brand-50", r.id === value && "bg-brand-50")}
                >
                  <span className="block truncate text-zinc-900">{label(r)}</span>
                  {sublabel && <span className="block truncate text-xs text-zinc-500">{sublabel(r)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Small option lists (warehouses, branches, categories) loaded in one request. */
export function OptionSelect({
  path,
  value,
  onChange,
  placeholder = "Select…",
  allowEmpty = true,
  label = (r) => r.name,
  params,
  invalid,
  className,
}: {
  path: string;
  value: string | number | null | undefined;
  onChange: (v: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  label?: (r: Row) => string;
  params?: Record<string, string | number | boolean>;
  invalid?: boolean;
  className?: string;
}) {
  const { data } = useListQuery({ path, params: { page_size: 200, ...params } });
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value)} invalid={invalid} className={className}>
      {allowEmpty && <option value="">{placeholder}</option>}
      {data?.results.map((r) => (
        <option key={r.id as number} value={r.id as number}>
          {label(r)}
        </option>
      ))}
    </Select>
  );
}
