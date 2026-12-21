import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useAppSelector } from "../../app/hooks";
import { LineItemsEditor, newLine, type Line } from "../../components/orders";
import { Button, Card, Field, Input, PageHeader, PageLoader, Textarea } from "../../components/ui";
import { Lookup, OptionSelect } from "../../components/ui/Lookup";
import { daysAgo, today, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation, useGetQuery, useUpdateMutation } from "../../services/api";

export default function PurchaseOrderFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);
  const { data: existing, isLoading } = useGetQuery({ path: `purchasing/orders/${id}/` }, { skip: !id });
  const [supplier, setSupplier] = useState<number | null>(null);
  const [supplierName, setSupplierName] = useState<string>();
  const [warehouse, setWarehouse] = useState(user?.warehouse ? String(user.warehouse) : "");
  const [orderDate, setOrderDate] = useState(today());
  const [expected, setExpected] = useState(daysAgo(-7));
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [create, { isLoading: creating }] = useCreateMutation();
  const [update, { isLoading: updating }] = useUpdateMutation();

  useEffect(() => {
    if (!existing) return;
    setSupplier(existing.supplier);
    setSupplierName(existing.supplier_name);
    setWarehouse(String(existing.warehouse));
    setOrderDate(existing.order_date);
    setExpected(existing.expected_date ?? "");
    setReference(existing.supplier_reference ?? "");
    setNotes(existing.notes ?? "");
    setLines(
      (existing.items as Row[]).map((i) => ({
        ...newLine(),
        product: i.product,
        product_name: i.product_name,
        sku: i.sku,
        unit: i.unit,
        quantity: String(toNumber(i.quantity)),
        price: String(toNumber(i.unit_cost)),
        tax_rate: String(toNumber(i.tax_rate)),
      })),
    );
  }, [existing]);

  if (id && isLoading) return <PageLoader />;

  const save = async (confirm: boolean) => {
    const valid = lines.filter((l) => l.product);
    if (!supplier || !warehouse || !valid.length) {
      toast.error("Choose a supplier, a warehouse and at least one product.");
      return;
    }
    const body = {
      supplier,
      warehouse: Number(warehouse),
      order_date: orderDate,
      expected_date: expected || null,
      supplier_reference: reference,
      notes,
      items: valid.map((l) => ({ product: l.product, quantity: l.quantity, unit_cost: l.price, tax_rate: l.tax_rate || 0 })),
    };
    try {
      const po = id ? await update({ path: `purchasing/orders/${id}/`, body }).unwrap() : await create({ path: "purchasing/orders/", body }).unwrap();
      if (confirm) {
        await create({ path: `purchasing/orders/${po.id}/confirm/`, body: {} }).unwrap();
        toast.success(`${po.order_number} confirmed`);
      } else toast.success(`${po.order_number} saved as draft`);
      navigate(`/purchasing/${po.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div>
      <PageHeader
        back={
          <Link to={id ? `/purchasing/${id}` : "/purchasing"} className="mb-1 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800">
            <ArrowLeft className="size-3" /> Back
          </Link>
        }
        title={id ? `Edit ${existing?.order_number}` : "New purchase order"}
        actions={
          <>
            <Button variant="secondary" loading={creating || updating} onClick={() => save(false)}>Save draft</Button>
            <Button loading={creating || updating} onClick={() => save(true)}>Save & place order</Button>
          </>
        }
      />
      <Card className="p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Field label="Supplier" required className="md:col-span-2">
            <Lookup path="suppliers/" params={{ is_active: true }} value={supplier} selectedLabel={supplierName} onChange={(sid, r) => { setSupplier(sid); setSupplierName(r?.name); }} sublabel={(r) => `${r.code} · ${r.payment_terms_days} day terms`} />
          </Field>
          <Field label="Deliver to warehouse" required>
            <OptionSelect path="warehouses/" params={{ is_active: true }} value={warehouse} onChange={setWarehouse} />
          </Field>
          <Field label="Order date" required>
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
          </Field>
        </div>
        <div className="mt-6">
          <LineItemsEditor kind="purchase" lines={lines} setLines={setLines} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <Field label="Expected delivery">
            <Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
          </Field>
          <Field label="Supplier bill / reference">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <Field label="Notes" className="md:col-span-2">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </Card>
    </div>
  );
}
