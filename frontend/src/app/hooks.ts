import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "./store";
import type { Module } from "../lib/types";

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export function useCan() {
  const perms = useAppSelector((s) => s.auth.user?.permissions ?? {});
  return {
    read: (m: Module) => !!perms[m]?.includes("r"),
    write: (m: Module) => !!perms[m]?.includes("w"),
  };
}
