export type Num = number | string | null | undefined;

export const toNumber = (v: Num) => (v === null || v === undefined || v === "" ? 0 : Number(v));

let currency = "NPR";
export const setCurrency = (c: string) => {
  currency = c || "NPR";
};
export const getCurrency = () => currency;

const moneyFmt = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const compactFmt = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** Nepali/Indian digit grouping: 12,34,567.00 */
export const money = (v: Num, withCurrency = true) =>
  `${withCurrency ? currency + " " : ""}${moneyFmt.format(toNumber(v))}`;
export const num = (v: Num) => numFmt.format(toNumber(v));
export const compact = (v: Num) => compactFmt.format(toNumber(v));
export const pct = (v: Num) => `${toNumber(v).toFixed(1)}%`;

export const date = (v?: string | null) =>
  v ? new Date(v.length === 10 ? v + "T00:00:00" : v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const dateTime = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";
export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const timeAgo = (v: string) => {
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return date(v);
};
export const humanize = (s?: string | null) =>
  s ? s.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "";
