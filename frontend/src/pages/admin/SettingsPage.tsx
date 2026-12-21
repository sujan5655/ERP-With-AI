import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { setUser } from "../../app/authSlice";
import { useAppDispatch, useAppSelector, useCan } from "../../app/hooks";
import { RecordForm, type FormField } from "../../components/CrudPage";
import { Button, Card, DescriptionList, Field, Input, PageHeader, PageLoader, Tabs } from "../../components/ui";
import { dateTime } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, fieldErrors, useCreateMutation, useGetQuery, useUpdateMeMutation, useUpdateMutation } from "../../services/api";

const companyFields: FormField[] = [
  { name: "name", label: "Trading name", required: true },
  { name: "legal_name", label: "Legal name" },
  { name: "code", label: "Company code", required: true },
  { name: "pan_number", label: "PAN / VAT number" },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Phone" },
  { name: "website", label: "Website", type: "url" },
  { name: "currency", label: "Currency code", hint: "Shown on all amounts, e.g. NPR" },
  { name: "default_tax_rate", label: "Default VAT %", type: "number" },
  { name: "address", label: "Address", type: "textarea" },
  { name: "invoice_terms", label: "Invoice terms & conditions", type: "textarea" },
];

function CompanyTab() {
  const can = useCan();
  const { data, isLoading } = useGetQuery({ path: "company/profile/" });
  const [values, setValues] = useState<Row>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [update, { isLoading: saving }] = useUpdateMutation();
  useEffect(() => {
    if (data) setValues(data);
  }, [data]);
  if (isLoading) return <PageLoader />;
  return (
    <Card className="max-w-3xl p-5">
      <fieldset disabled={!can.write("settings")}>
        <RecordForm fields={companyFields} values={values} setValues={setValues} errors={errors} editing />
      </fieldset>
      {can.write("settings") && (
        <div className="mt-5 flex justify-end">
          <Button
            loading={saving}
            onClick={async () => {
              try {
                const body = Object.fromEntries(companyFields.map((f) => [f.name, values[f.name]]));
                await update({ path: "company/profile/", body }).unwrap();
                setErrors({});
                toast.success("Company profile saved");
              } catch (e) {
                setErrors(fieldErrors(e));
                toast.error(errorMessage(e));
              }
            }}
          >
            Save company profile
          </Button>
        </div>
      )}
    </Card>
  );
}

function ProfileTab() {
  const user = useAppSelector((s) => s.auth.user)!;
  const dispatch = useAppDispatch();
  const [form, setForm] = useState({ first_name: user.first_name, last_name: user.last_name, phone: user.phone, job_title: user.job_title });
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [updateMe, { isLoading }] = useUpdateMeMutation();
  const [post, { isLoading: changing }] = useCreateMutation();
  return (
    <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <h3 className="mb-4 text-sm font-semibold">My profile</h3>
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name"><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
          <Field label="Last name"><Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Job title"><Input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} /></Field>
        </div>
        <div className="mt-5 border-t border-zinc-100 pt-4">
          <DescriptionList items={[["Email", user.email], ["Role", user.role_display], ["Branch", user.branch_name], ["Last sign-in", dateTime(user.last_login)]]} />
        </div>
        <div className="mt-5 flex justify-end">
          <Button
            loading={isLoading}
            onClick={async () => {
              try {
                const u = await updateMe(form).unwrap();
                dispatch(setUser(u));
                toast.success("Profile updated");
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            Save profile
          </Button>
        </div>
      </Card>
      <Card className="h-fit p-5">
        <h3 className="mb-4 text-sm font-semibold">Change password</h3>
        <div className="space-y-4">
          <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label="New password" hint="At least 8 characters, not too common."><Input type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
          <Field label="Confirm new password" error={pw.confirm && pw.confirm !== pw.new_password ? "Passwords don't match" : undefined}>
            <Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </Field>
        </div>
        <div className="mt-5 flex justify-end">
          <Button
            loading={changing}
            disabled={!pw.current_password || !pw.new_password || pw.new_password !== pw.confirm}
            onClick={async () => {
              try {
                await post({ path: "auth/change-password/", body: { current_password: pw.current_password, new_password: pw.new_password } }).unwrap();
                setPw({ current_password: "", new_password: "", confirm: "" });
                toast.success("Password changed");
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            Update password
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as "company" | "profile") ?? "company";
  return (
    <div>
      <PageHeader title="Settings" description="Company details used on invoices, and your own account." />
      <Tabs value={tab} onChange={(v) => setParams({ tab: v })} tabs={[{ value: "company", label: "Company" }, { value: "profile", label: "My account" }]} />
      {tab === "company" ? <CompanyTab /> : <ProfileTab />}
    </div>
  );
}
