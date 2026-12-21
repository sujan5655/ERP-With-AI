import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { loggedOut, setTokens } from "../app/authSlice";
import type { Paginated, Row, User } from "../lib/types";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as { auth: { access: string | null } }).auth.access;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

// Only one refresh at a time: refresh tokens rotate, so parallel refreshes would invalidate each other.
let refreshing: Promise<boolean> | null = null;

const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, apiCtx, extra) => {
  if (refreshing) await refreshing;
  let result = await rawBaseQuery(args, apiCtx, extra);
  if (result.error?.status !== 401) return result;

  const refresh = (apiCtx.getState() as { auth: { refresh: string | null } }).auth.refresh;
  if (!refresh) {
    apiCtx.dispatch(loggedOut());
    return result;
  }
  if (!refreshing) {
    refreshing = (async () => {
      const r = await rawBaseQuery({ url: "auth/token/refresh/", method: "POST", body: { refresh } }, apiCtx, extra);
      if (r.data) {
        const data = r.data as { access: string; refresh?: string };
        apiCtx.dispatch(setTokens(data));
        return true;
      }
      apiCtx.dispatch(loggedOut());
      return false;
    })().finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  }
  if (await refreshing) result = await rawBaseQuery(args, apiCtx, extra);
  return result;
};

type Params = Record<string, string | number | boolean | undefined | null>;

const clean = (p?: Params) =>
  Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/**
 * One generic set of endpoints serves every resource. Any mutation invalidates
 * all cached lists so totals, stock levels and balances are always fresh.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Data", "Me"],
  endpoints: (b) => ({
    login: b.mutation<{ user: User; tokens: { access: string; refresh: string } }, { email: string; password: string }>({
      query: (body) => ({ url: "auth/login/", method: "POST", body }),
    }),
    me: b.query<User, void>({ query: () => "auth/me/", providesTags: ["Me"] }),
    updateMe: b.mutation<User, Partial<User>>({
      query: (body) => ({ url: "auth/me/", method: "PATCH", body }),
      invalidatesTags: ["Me"],
    }),
    list: b.query<Paginated<Row>, { path: string; params?: Params }>({
      query: ({ path, params }) => ({ url: path, params: clean(params) }),
      providesTags: ["Data"],
    }),
    get: b.query<Row, { path: string; params?: Params }>({
      query: ({ path, params }) => ({ url: path, params: clean(params) }),
      providesTags: ["Data"],
    }),
    create: b.mutation<Row, { path: string; body: unknown }>({
      query: ({ path, body }) => ({ url: path, method: "POST", body }),
      invalidatesTags: ["Data"],
    }),
    update: b.mutation<Row, { path: string; body: unknown }>({
      query: ({ path, body }) => ({ url: path, method: "PATCH", body }),
      invalidatesTags: ["Data"],
    }),
    remove: b.mutation<void, { path: string }>({
      query: ({ path }) => ({ url: path, method: "DELETE" }),
      invalidatesTags: ["Data"],
    }),
  }),
});

export const {
  useLoginMutation,
  useMeQuery,
  useUpdateMeMutation,
  useListQuery,
  useGetQuery,
  useCreateMutation,
  useUpdateMutation,
  useRemoveMutation,
} = api;

/** Extracts a readable message from an RTK Query error. */
export function errorMessage(err: unknown, fallback = "Something went wrong."): string {
  const e = err as { status?: number | string; data?: { detail?: string; errors?: Record<string, string[]> } };
  if (!e) return fallback;
  if (e.data?.detail) return e.data.detail;
  if (e.status === "FETCH_ERROR") return "Cannot reach the server. Check your connection.";
  if (e.status === 403) return "You don't have permission to do that.";
  return fallback;
}

export function fieldErrors(err: unknown): Record<string, string> {
  const errors = (err as { data?: { errors?: Record<string, unknown> } })?.data?.errors;
  if (!errors || Array.isArray(errors)) return {};
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, Array.isArray(v) ? String(v[0]) : String(v)]));
}

/** Download a CSV (or any file) with the auth header. */
export async function downloadFile(path: string, filename: string, token: string | null) {
  const res = await fetch(`${API_URL}/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
