export type Level = "r" | "rw";
export type Module =
  | "dashboard" | "catalog" | "inventory" | "warehouses" | "suppliers" | "purchasing" | "customers"
  | "sales" | "payments" | "reports" | "users" | "audit" | "settings" | "ai";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  job_title: string;
  role: string;
  role_display: string;
  branch: number | null;
  branch_name: string | null;
  warehouse: number | null;
  warehouse_name: string | null;
  permissions: Partial<Record<Module, Level>>;
  last_login: string | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export interface OrderItem {
  id?: number;
  product: number;
  product_name?: string;
  sku?: string;
  unit?: string;
  quantity: string | number;
  unit_price?: string | number;
  unit_cost?: string | number;
  discount_percent?: string | number;
  tax_rate?: string | number;
  received_quantity?: string;
  remaining_quantity?: string;
  total?: string;
  tax_amount?: string;
  discount_amount?: string;
  gross_amount?: string;
  subtotal?: string;
}
