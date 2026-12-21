import type { ReactNode } from "react";
import { date } from "../lib/format";
import type { Row } from "../lib/types";
import { useGetQuery } from "../services/api";
import { Card } from "./ui";

/** Printable business document (tax invoice, purchase order). */
export function DocumentView({
  title,
  number,
  meta,
  party,
  partyLabel,
  children,
  footer,
  watermark,
}: {
  title: string;
  number: string;
  meta: [string, ReactNode][];
  party: Row;
  partyLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  watermark?: string;
}) {
  const { data: company } = useGetQuery({ path: "company/profile/" });
  return (
    <Card className="print-area relative overflow-hidden p-8">
      {watermark && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-12 text-7xl font-bold tracking-widest text-zinc-100 uppercase">{watermark}</span>
        </div>
      )}
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-200 pb-6">
          <div>
            <div className="text-lg font-semibold text-zinc-900">{(company?.legal_name as string) || (company?.name as string)}</div>
            <div className="mt-1 text-xs leading-relaxed whitespace-pre-line text-zinc-500">
              {company?.address as string}
              {company?.phone ? `\nTel: ${company.phone}` : ""}
              {company?.email ? ` · ${company.email}` : ""}
              {company?.pan_number ? `\nPAN/VAT: ${company.pan_number}` : ""}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold tracking-widest text-brand-700 uppercase">{title}</div>
            <div className="mt-1 font-mono text-lg font-semibold">{number}</div>
            <dl className="mt-2 space-y-0.5 text-xs">
              {meta.map(([k, v]) => (
                <div key={k} className="flex justify-end gap-3">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-medium text-zinc-800">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="py-5">
          <div className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">{partyLabel}</div>
          <div className="mt-1 text-sm font-semibold text-zinc-900">{party.name}</div>
          <div className="text-xs leading-relaxed text-zinc-500">
            {party.address && <div>{party.address}</div>}
            {(party.phone || party.email) && <div>{[party.phone, party.email].filter(Boolean).join(" · ")}</div>}
            {party.tax_number && <div>PAN/VAT: {party.tax_number}</div>}
          </div>
        </div>
        {children}
        {footer && <div className="mt-6 border-t border-zinc-100 pt-4 text-xs text-zinc-500">{footer}</div>}
        <div className="mt-8 hidden justify-between text-xs text-zinc-500 print:flex">
          <span>Printed {date(new Date().toISOString())}</span>
          <span className="w-48 border-t border-zinc-400 pt-1 text-center">Authorised signature</span>
        </div>
      </div>
    </Card>
  );
}

export function ItemsTable({ head, rows }: { head: { label: string; right?: boolean }[]; rows: ReactNode[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-y border-zinc-200 bg-zinc-50 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          {head.map((h) => (
            <th key={h.label} className={`px-3 py-2 ${h.right ? "text-right" : "text-left"}`}>
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-100">
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} className={`px-3 py-2 ${head[j].right ? "tabular text-right" : ""}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
