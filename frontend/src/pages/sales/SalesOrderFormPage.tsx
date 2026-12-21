import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useAppSelector } from "../../app/hooks";
import { LineItemsEditor, newLine, type Line } from "../../components/orders";
import { Button, Card, Field, Input, PageHeader, PageLoader, Textarea } from "../../components/ui";
import { Lookup, OptionSelect } from "../../components/ui/Lookup";
import { money, today, toNumber } from "../../lib/format";
import type { Row } from "../../lib/types";
import { errorMessage, useCreateMutation, useGetQuery, useUpdateMutation } from "../../services/api";

export default function SalesOrderFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);
  const { data: existing, isLoading } = useGetQuery({ path: `sales/orders/${id}/` }, { skip: !id });
  const [customer, setCustomer] = useState<number | null>(null);
  const [customerRow, setCustomerRow] = useState<Row | null>(null);
  const [warehouse, setWarehouse] = useState<string>(user?.warehouse ? String(user.warehouse) : "");
  const [orderDate, setOrderDate] = useState(today());
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [create, { isLoading: creating }] = useCreateMutation();
  const [update, { isLoading: updating }] = useUpdateMutation();
  const [confirmAfter, setConfirmAfter] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setCustomer(existing.customer);
    setCustomerRow({ name: existing.customer_name });
    setWarehouse(String(existing.warehouse));
    setOrderDate(existing.order_date);
    setDueDate(existing.due_date ?? "");
    setNotes(existing.notes ?? "");
    setLines(
      (existing.items as Row[]).map((i) => ({
        ...newLine(),
        product: i.product,
        product_name: i.product_name,
        sku: i.sku,
        unit: i.unit,
        quantity: String(toNumber(i.quantity)),
        price: String(toNumber(i.unit_price)),
        discount_percent: String(toNumber(i.discount_percent)),
        tax_rate: String(toNumber(i.tax_rate)),
      })),
    );
  }, [existing]);

  if (id && isLoading) return <PageLoader />;
  if (existing && existing.status !== "DRAFT")
    return <p className="text-sm text-zinc-500">Only drafts can be edited. <Link className="text-brand-700" to={`/sales/${id}`}>Back to order</Link></p>;

  const save = async (invoice: boolean) => {
    const valid = lines.filter((l) => l.product);
    if (!customer || !warehouse || !valid.length) {
      toast.error("Choose a customer, a warehouse and at least one product.");
      return;
    }
    const body = {
      customer,
      warehouse: Number(warehouse),
      order_date: orderDate,
      due_date: dueDate || null,
      notes,
      items: valid.map((l) => ({
        product: l.product,
        quantity: l.quantity,
        unit_price: l.price,
        discount_percent: l.discount_percent || 0,
        tax_rate: l.tax_rate || 0,
      })),
    };
    setConfirmAfter(invoice);
    try {
      const order = id
        ? await update({ path: `sales/orders/${id}/`, body }).unwrap()
        : await create({ path: "sales/orders/", body }).unwrap();
      if (invoice) {
        try {
          const inv = await create({ path: `sales/orders/${order.id}/confirm/`, body: {} }).unwrap();
          toast.success(`Invoice ${inv.invoice_number} issued`);
        } catch (e) {
          toast.error(`Saved as draft, but invoicing failed: ${errorMessage(e)}`);
        }
      } else toast.success(`Draft ${order.order_number} saved`);
      navigate(`/sales/${order.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div>
      <PageHeader
        back={
          <Link to={id ? `/sales/${id}` : "/sales"} className="mb-1 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800">
            <ArrowLeft className="size-3" /> Back
          </Link>
        }
        title={id ? `Edit ${existing?.order_number}` : "New sale"}
        description="Save as a quotation, or invoice straight away to deduct stock."
        actions={
          <>
            <Button variant="secondary" loading={(creating || updating) && !confirmAfter} onClick={() => save(false)}>Save draft</Button>
            <Button loading={(creating || updating) && confirmAfter} onClick={() => save(true)}>Save & issue invoice</Button>
          </>
        }
      />
      <Card className="p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Field label="Customer" required className="md:col-span-2">
            <Lookup
              path="customers/"
              params={{ is_active: true }}
              value={customer}
              selectedLabel={customerRow?.name}
              onChange={(cid, r) => {
                setCustomer(cid);
                setCustomerRow(r);
              }}
              sublabel={(r) => `${r.code} · ${r.phone || r.customer_type}${toNumber(r.outstanding_balance) ? ` · owes ${money(r.outstanding_balance)}` : ""}`}
              placeholder="Search customers…"
            />
            {customerRow && toNumber(customerRow.credit_limit) > 0 && (
              <p className="mt-1 text-xs text-zinc-500">
                Credit limit {money(customerRow.credit_limit)} · outstanding {money(customerRow.outstanding_balance)}
              </p>
            )}
          </Field>
          <Field label="Sell from warehouse" required>
            <OptionSelect path="warehouses/" params={{ is_active: true }} value={warehouse} onChange={setWarehouse} />
          </Field>
          <Field label="Date" required>
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
          </Field>
        </div>
        <div className="mt-6">
          <LineItemsEditor kind="sales" lines={lines} setLines={setLines} warehouse={warehouse} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <Field label="Due date" hint="Defaults to the customer's payment terms">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Notes" className="md:col-span-3">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery instructions, warranty notes…" />
          </Field>
        </div>
      </Card>
    </div>
  );
}
