import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useCan } from "../app/hooks";
import type { Module, Row } from "../lib/types";
import { errorMessage, fieldErrors, useCreateMutation, useRemoveMutation, useUpdateMutation } from "../services/api";
import { DataTable, SearchBox, Toolbar, useTable, type Column } from "./ui/DataTable";
import { Button, Card, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Textarea } from "./ui";
import { OptionSelect } from "./ui/Lookup";

export interface FormField {
  name: string;
  label: string;
  type?: "text" | "email" | "number" | "textarea" | "select" | "relation" | "checkbox" | "password" | "url";
  options?: { value: string; label: string }[];
  path?: string; // for relation
  required?: boolean;
  hint?: string;
  span?: 1 | 2;
  default?: unknown;
  hideOnEdit?: boolean;
  placeholder?: string;
}

export interface FilterDef {
  name: string;
  label: string;
  options?: { value: string; label: string }[];
  path?: string;
}

export function RecordForm({
  fields,
  values,
  setValues,
  errors,
  editing,
}: {
  fields: FormField[];
  values: Row;
  setValues: (v: Row) => void;
  errors: Record<string, string>;
  editing: boolean;
}) {
  const set = (name: string, value: unknown) => setValues({ ...values, [name]: value });
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields
        .filter((f) => !(editing && f.hideOnEdit))
        .map((f) => {
          const span = f.span === 1 ? "" : f.type === "textarea" || f.span === 2 ? "sm:col-span-2" : "";
          if (f.type === "checkbox") {
            return (
              <label key={f.name} className={`flex items-center gap-2 text-sm ${span}`}>
                <input
                  type="checkbox"
                  className="size-4 rounded border-zinc-300 text-brand-600 focus:ring-brand-500"
                  checked={!!values[f.name]}
                  onChange={(e) => set(f.name, e.target.checked)}
                />
                {f.label}
              </label>
            );
          }
          const v = values[f.name] ?? "";
          let input: ReactNode;
          if (f.type === "textarea") input = <Textarea value={v} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />;
          else if (f.type === "select")
            input = (
              <Select value={v} onChange={(e) => set(f.name, e.target.value)} invalid={!!errors[f.name]}>
                {!f.required && <option value="">—</option>}
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            );
          else if (f.type === "relation")
            input = (
              <OptionSelect
                path={f.path!}
                value={v}
                onChange={(val) => set(f.name, val ? Number(val) : null)}
                placeholder={f.required ? "Select…" : "— None —"}
                invalid={!!errors[f.name]}
              />
            );
          else
            input = (
              <Input
                type={f.type ?? "text"}
                step={f.type === "number" ? "any" : undefined}
                value={v}
                placeholder={f.placeholder}
                onChange={(e) => set(f.name, e.target.value)}
                invalid={!!errors[f.name]}
                autoComplete={f.type === "password" ? "new-password" : undefined}
              />
            );
          return (
            <Field key={f.name} label={f.label} required={f.required} error={errors[f.name]} hint={f.hint} className={span}>
              {input}
            </Field>
          );
        })}
    </div>
  );
}

export function useRecordEditor(path: string, fields: FormField[], noun: string, transform?: (v: Row) => Row) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [values, setValues] = useState<Row>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [create, { isLoading: creating }] = useCreateMutation();
  const [update, { isLoading: updating }] = useUpdateMutation();

  const defaults = () => Object.fromEntries(fields.map((f) => [f.name, f.default ?? (f.type === "checkbox" ? false : "")]));

  const openNew = (initial?: Row) => {
    setEditing(null);
    setValues({ ...defaults(), ...initial });
    setErrors({});
    setOpen(true);
  };
  const openEdit = (row: Row) => {
    setEditing(row);
    setValues({ ...defaults(), ...Object.fromEntries(fields.map((f) => [f.name, row[f.name] ?? (f.type === "checkbox" ? false : "")])) });
    setErrors({});
    setOpen(true);
  };
  const save = async () => {
    const body: Row = {};
    for (const f of fields) {
      if (editing && f.hideOnEdit) continue;
      let v = values[f.name];
      if (f.type === "password" && !v) continue;
      if ((f.type === "relation" || f.type === "number") && v === "") v = null;
      body[f.name] = v;
    }
    try {
      const payload = transform ? transform(body) : body;
      if (editing) await update({ path: `${path}${editing.id}/`, body: payload }).unwrap();
      else await create({ path, body: payload }).unwrap();
      toast.success(`${noun} ${editing ? "updated" : "created"}`);
      setOpen(false);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    }
  };

  const modal = (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={editing ? `Edit ${noun.toLowerCase()}` : `New ${noun.toLowerCase()}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={creating || updating}>
            {editing ? "Save changes" : `Create ${noun.toLowerCase()}`}
          </Button>
        </>
      }
    >
      <RecordForm fields={fields} values={values} setValues={setValues} errors={errors} editing={!!editing} />
    </Modal>
  );
  return { openNew, openEdit, modal };
}

export default function CrudPage({
  title,
  description,
  noun,
  path,
  module,
  columns,
  fields,
  filters = [],
  ordering,
  searchPlaceholder,
  embedded,
  transform,
}: {
  title: string;
  description?: string;
  noun: string;
  path: string;
  module: Module;
  columns: Column[];
  fields: FormField[];
  filters?: FilterDef[];
  ordering?: string;
  searchPlaceholder?: string;
  embedded?: boolean;
  transform?: (v: Row) => Row;
}) {
  const can = useCan();
  const writable = can.write(module);
  const table = useTable(path, { ordering });
  const editor = useRecordEditor(path, fields, noun, transform);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [remove, { isLoading: removing }] = useRemoveMutation();

  const allColumns: Column[] = writable
    ? [
        ...columns,
        {
          key: "_actions",
          header: "",
          align: "right",
          render: (row) => (
            <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <button className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" onClick={() => editor.openEdit(row)} aria-label="Edit">
                <Pencil className="size-3.5" />
              </button>
              <button className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(row)} aria-label="Delete">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ),
        },
      ]
    : columns;

  const content = (
    <Card>
      <Toolbar>
        <SearchBox value={table.search} onChange={table.setSearch} placeholder={searchPlaceholder ?? `Search ${title.toLowerCase()}…`} />
        {filters.map((f) =>
          f.path ? (
            <OptionSelect
              key={f.name}
              path={f.path}
              value={(table.filters[f.name] as string) ?? ""}
              onChange={(v) => table.setFilter(f.name, v)}
              placeholder={`All ${f.label.toLowerCase()}`}
              className="w-auto"
            />
          ) : (
            <Select key={f.name} className="w-auto" value={(table.filters[f.name] as string) ?? ""} onChange={(e) => table.setFilter(f.name, e.target.value)}>
              <option value="">All {f.label.toLowerCase()}</option>
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          ),
        )}
        <div className="flex-1" />
        {embedded && writable && (
          <Button icon={<Plus className="size-4" />} onClick={() => editor.openNew()}>
            New {noun.toLowerCase()}
          </Button>
        )}
      </Toolbar>
      <DataTable
        columns={allColumns}
        rows={table.rows}
        loading={table.isLoading}
        fetching={table.isFetching}
        table={table}
        onRowClick={writable ? editor.openEdit : undefined}
      />
    </Card>
  );

  return (
    <div>
      {!embedded && (
        <PageHeader
          title={title}
          description={description}
          actions={
            writable && (
              <Button icon={<Plus className="size-4" />} onClick={() => editor.openNew()}>
                New {noun.toLowerCase()}
              </Button>
            )
          }
        />
      )}
      {content}
      {editor.modal}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete ${noun.toLowerCase()}?`}
        message={
          <>
            <b>{(deleting?.name as string) ?? (deleting?.email as string)}</b> will be permanently removed. Records already used in
            transactions can't be deleted — deactivate them instead.
          </>
        }
        danger
        confirmLabel="Delete"
        loading={removing}
        onConfirm={async () => {
          try {
            await remove({ path: `${path}${deleting!.id}/` }).unwrap();
            toast.success(`${noun} deleted`);
          } catch (err) {
            toast.error(errorMessage(err));
          }
          setDeleting(null);
        }}
      />
    </div>
  );
}

export const activeBadge = (row: Row) =>
  row.is_active ? (
    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
      <span className="size-1.5 rounded-full bg-emerald-500" /> Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
      <span className="size-1.5 rounded-full bg-zinc-300" /> Inactive
    </span>
  );
