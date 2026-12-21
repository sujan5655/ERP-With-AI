import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { User } from "../lib/types";

interface AuthState {
  user: User | null;
  access: string | null;
  refresh: string | null;
}

const initialState: AuthState = {
  user: null,
  access: localStorage.getItem("erp.access"),
  refresh: localStorage.getItem("erp.refresh"),
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setTokens(state, action: PayloadAction<{ access: string; refresh?: string }>) {
      state.access = action.payload.access;
      localStorage.setItem("erp.access", action.payload.access);
      if (action.payload.refresh) {
        state.refresh = action.payload.refresh;
        localStorage.setItem("erp.refresh", action.payload.refresh);
      }
    },
    setUser(state, action: PayloadAction<User>) {
      state.user = action.payload;
    },
    loggedOut(state) {
      state.user = null;
      state.access = null;
      state.refresh = null;
      localStorage.removeItem("erp.access");
      localStorage.removeItem("erp.refresh");
    },
  },
});

export const { setTokens, setUser, loggedOut } = authSlice.actions;
export default authSlice.reducer;
