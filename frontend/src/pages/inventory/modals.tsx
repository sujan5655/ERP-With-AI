import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input, Modal, Select, Textarea } from "../../components/ui";
import { Lookup, OptionSelect } from "../../components/ui/Lookup";
import { num } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, fieldErrors, useCreateMutation, useListQuery } from "../../services/api";

function useOnHand(product?: number | null, warehouse?: string | number | null) {
  const { data } = useListQuery(
    { path: "inventory/stock/", params: { product: product ?? undefined, warehouse: warehouse ?? undefined } },
    { skip: !product || !warehouse },
  );
  return data?.results[0];
}

export const REASONS = [
  { value: "STOCK_COUNT", label: "Physical stock count" },
  { value: "DAMAGED", label: "Damaged goods" },
  { value: "EXPIRED", label: "Expired" },
  { value: "LOST", label: "Lost / theft" },
  { value: "FOUND", label: "Found" },
  { value: "OPENING", label: "Opening balance" },
  { value: "OTHER", label: "Other" },
];

export function AdjustModal({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: Row | null }) {
  const [product, setProduct] = useState<number | null>(null);
  const [productLabel, setProductLabel] = useState<string>();
  const [warehouse, setWarehouse] = useState("");
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("STOCK_COUNT");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [create, { isLoading }] = useCreateMutation();
  const current = useOnHand(product, warehouse);

  useEffect(() => {
    if (open) {
      setProduct(preset?.product ?? null);
      setProductLabel(preset?.product_name);
      setWarehouse(preset?.warehouse ? String(preset.warehouse) : "");
      setCounted("");
      setReason("STOCK_COUNT");
      setNote("");
      setErrors({});
    }
  }, [open, preset]);

  const diff = counted !== "" && current ? Number(counted) - Number(current.quantity) : null;

  const submit = async () => {
    try {
      const r = await create({
        path: "inventory/adjustments/",
        body: { product, warehouse: Number(warehouse), counted_quantity: counted, reason, note },
      }).unwrap();
      toast.success(`${r.adjustment_number} posted`);
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Stock adjustment"
      description="Record a physical count, damage or loss. The difference is posted to the stock ledger."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} loading={isLoading} disabled={!product || !warehouse || counted === ""}>Post adjustment</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Product" required className="sm:col-span-2" error={errors.product}>
          <Lookup path="catalog/products/" value={product} selectedLabel={productLabel} onChange={(id, r) => { setProduct(id); setProductLabel(r?.name); }} sublabel={(r) => r.sku} />
        </Field>
        <Field label="Warehouse" required error={errors.warehouse}>
          <OptionSelect path="warehouses/" params={{ is_active: true }} value={warehouse} onChange={setWarehouse} />
        </Field>
        <Field label="Reason" required>
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </Field>
        <Field label="System quantity">
          <Input disabled value={current ? num(current.quantity) : product && warehouse ? "0" : ""} />
        </Field>
        <Field label="Counted quantity" required error={errors.counted_quantity}
          hint={diff !== null ? `Difference: ${diff > 0 ? "+" : ""}${num(diff)}` : undefined}>
          <Input type="number" min="0" step="any" value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
        <Field label="Note" className="sm:col-span-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Screen cracked during unloading" />
        </Field>
      </div>
    </Modal>
  );
}

export function TransferModal({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: Row | null }) {
  const [product, setProduct] = useState<number | null>(null);
  const [productLabel, setProductLabel] = useState<string>();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [create, { isLoading }] = useCreateMutation();
  const available = useOnHand(product, from);

  useEffect(() => {
    if (open) {
      setProduct(preset?.product ?? null);
      setProductLabel(preset?.product_name);
      setFrom(preset?.warehouse ? String(preset.warehouse) : "");
      setTo("");
      setQty("");
      setNote("");
    }
  }, [open, preset]);

  const submit = async () => {
    try {
      const r = await create({
        path: "inventory/transfers/",
        body: { product, from_warehouse: Number(from), to_warehouse: Number(to), quantity: qty, note },
      }).unwrap();
      toast.success(`${r.transfer_number}: ${num(r.quantity)} moved to ${r.to_warehouse_name}`);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const tooMuch = available && qty !== "" && Number(qty) > Number(available.quantity);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer stock"
      description="Move goods between warehouses. Cost moves with the stock."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} loading={isLoading} disabled={!product || !from || !to || !qty || !!tooMuch}>Transfer</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Product" required className="sm:col-span-2">
          <Lookup path="catalog/products/" value={product} selectedLabel={productLabel} onChange={(id, r) => { setProduct(id); setProductLabel(r?.name); }} sublabel={(r) => `${r.sku} · ${num(r.stock_on_hand)} in stock`} />
        </Field>
        <Field label="From warehouse" required hint={available ? `${num(available.quantity)} available` : undefined}>
          <OptionSelect path="warehouses/" params={{ is_active: true }} value={from} onChange={setFrom} />
        </Field>
        <Field label="To warehouse" required>
          <OptionSelect path="warehouses/" params={{ is_active: true }} value={to} onChange={setTo} />
        </Field>
        <Field label="Quantity" required error={tooMuch ? "More than available" : undefined}>
          <Input type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Note" className="sm:col-span-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
