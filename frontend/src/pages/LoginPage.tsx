import { Boxes, LineChart, Receipt } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { setTokens, setUser } from "../app/authSlice";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { Button, Field, Input } from "../components/ui";
import { errorMessage, useLoginMutation } from "../services/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [login, { isLoading }] = useLoginMutation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const token = useAppSelector((s) => s.auth.access);
  const user = useAppSelector((s) => s.auth.user);

  if (token && user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await login({ email, password }).unwrap();
      dispatch(setTokens(res.tokens));
      dispatch(setUser(res.user));
      navigate((location.state as { from?: string })?.from ?? "/", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Sign-in failed."));
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-white lg:flex">
        <div className="absolute -top-40 -right-40 size-[28rem] rounded-full bg-brand-600/30 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-md bg-brand-500 font-bold">R</div>
          <span className="text-lg font-semibold">Retail ERP</span>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-3xl leading-tight font-semibold">Every branch, every warehouse, one set of books.</h1>
          <p className="mt-3 text-zinc-400">
            Purchasing, stock, invoicing and collections in one place — with live margins and an assistant that reads your numbers.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300">
            <li className="flex items-center gap-3"><Boxes className="size-4 text-brand-200" /> Multi-warehouse stock with weighted-average costing</li>
            <li className="flex items-center gap-3"><Receipt className="size-4 text-brand-200" /> VAT invoices, credit limits and receivables aging</li>
            <li className="flex items-center gap-3"><LineChart className="size-4 text-brand-200" /> Profit, VAT and inventory reports with CSV export</li>
          </ul>
        </div>
        <p className="relative text-xs text-zinc-500">© {new Date().getFullYear()} Retail ERP</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
            <p className="mt-1 text-sm text-zinc-500">Use the account your administrator created for you.</p>
          </div>
          {error && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Field label="Password">
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" loading={isLoading}>
            Sign in
          </Button>
          {import.meta.env.VITE_SHOW_DEMO_LOGIN !== "false" && (
            <div className="rounded-md border border-dashed border-zinc-300 p-3 text-xs text-zinc-500">
              <p className="font-medium text-zinc-700">Demo accounts (password <code>Demo@12345</code>)</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  ["Admin", "admin@retailerp.com.np"],
                  ["Branch mgr", "manager.ktm@retailerp.com.np"],
                  ["Warehouse", "warehouse@retailerp.com.np"],
                  ["Sales", "sales@retailerp.com.np"],
                  ["Accounts", "accounts@retailerp.com.np"],
                ].map(([label, mail]) => (
                  <button
                    type="button"
                    key={mail}
                    className="rounded border border-zinc-200 bg-white px-2 py-1 hover:border-brand-500 hover:text-brand-700"
                    onClick={() => {
                      setEmail(mail);
                      setPassword("Demo@12345");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
