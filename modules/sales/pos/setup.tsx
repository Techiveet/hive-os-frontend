"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { pos, type BusinessType, type Options, type Register } from "./api";
import { Field, Problem } from "./parts";

const businesses: Record<BusinessType, [string, string]> = {
  supermarket: ["Supermarket", "A big box for the scanner, a list of goods, and labels from the scale."],
  shop: ["Shop", "Goods to choose by name, category or barcode."],
  cafe: ["Café", "Drinks and food on large buttons. Tables too, when Hospitality is on."],
  restaurant: ["Restaurant", "Counter sales here; tables, waiters and kitchen in Hospitality, with one drawer for both."],
};

export function Setup({ options }: { options: Options }) {
  const [editing, setEditing] = useState<Register | "new" | null>(options.registers.length ? null : "new");
  if (editing) return <RegisterForm key={editing === "new" ? "new" : editing.id} register={editing === "new" ? null : editing} options={options} onClose={() => setEditing(null)} />;
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">Tills</h2><Button className="h-11" onClick={() => setEditing("new")}>Add a till</Button></div>
      <ul className="divide-y rounded-xl border bg-card">{options.registers.map((one) => <li key={one.id} className="flex items-center justify-between gap-4 px-4 py-3"><span><span className="flex items-center gap-2 font-medium">{one.name}{!one.is_active ? <Badge variant="secondary">Off</Badge> : null}</span><span className="text-sm text-muted-foreground">{businesses[one.business_type][0]}, {one.warehouse?.name}{one.fiscal_machine_number ? `, fiscal machine ${one.fiscal_machine_number}` : ""}</span></span><Button variant="outline" className="h-11" onClick={() => setEditing(one)}>Change</Button></li>)}</ul>
      <p className="max-w-prose text-sm text-muted-foreground">Receipts from here say that they are not tax receipts. The official receipt comes from your fiscal machine, and its number can be written on each sale.{options.fiscal_connected ? "" : " A direct connection to the tax authority is not set up."}</p>
    </section>
  );
}

function RegisterForm({ register, options, onClose }: { register: Register | null; options: Options; onClose: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState({
    name: register?.name ?? "", code: register?.code ?? `T${options.registers.length + 1}`, business_type: register?.business_type ?? ("shop" as BusinessType), warehouse_id: String(register?.warehouse_id ?? options.warehouses[0]?.id ?? ""),
    receipt_size: register?.receipt_size ?? "80mm", fiscal_machine_number: register?.fiscal_machine_number ?? "", discount: String(register?.discount_limits?.["*"] ?? 0), outlet_id: String(register?.outlet_id ?? ""), is_active: register?.is_active ?? true,
  });
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const serves = options.tables && ["cafe", "restaurant"].includes(form.business_type);
  const outlets = useQuery({ queryKey: ["pos", getWorkspaceScopeKey(), "outlets"], queryFn: pos.outlets, enabled: serves, retry: false });
  const set = (next: Partial<typeof form>) => setForm({ ...form, ...next });
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const { discount, ...rest } = form;
    try {
      await pos.saveRegister(register?.id ?? null, { ...rest, warehouse_id: Number(form.warehouse_id), outlet_id: serves && form.outlet_id ? Number(form.outlet_id) : null, customer_id: register?.customer_id ?? null, fiscal_machine_number: form.fiscal_machine_number || null, discount_limits: { ...register?.discount_limits, "*": Number(discount || 0) } });
      toast.success("Till saved."); await client.invalidateQueries({ queryKey: ["pos"] }); onClose();
    } catch (failure) { setError(getErrorMessage(failure, "The till could not be saved.")); setBusy(false); }
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="max-w-3xl space-y-6 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="text-xl font-semibold">{register ? register.name : options.registers.length ? "New till" : "Set up your first till"}</h2>
      <fieldset><legend className="mb-2 text-sm font-medium">What kind of place is it?</legend><div className="grid gap-2 sm:grid-cols-2">{(Object.entries(businesses) as [BusinessType, [string, string]][]).map(([value, [name, text]]) => <label key={value} className="flex cursor-pointer gap-3 rounded-lg border p-4 has-[:checked]:border-primary has-[:checked]:bg-primary/5"><input type="radio" name="business" className="mt-0.5 size-5" checked={form.business_type === value} onChange={() => set({ business_type: value })} /><span><span className="block font-medium">{name}</span><span className="text-sm text-muted-foreground">{text}</span></span></label>)}</div></fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required maxLength={120} placeholder="Main till" value={form.name} onChange={(event) => set({ name: event.target.value })} />
        <Field label="Short code" required maxLength={20} pattern="[A-Za-z0-9_\-]+" value={form.code} onChange={(event) => set({ code: event.target.value })} />
        <div className="grid content-start gap-1.5"><Label htmlFor="pos-store">Goods come from</Label><NativeSelect id="pos-store" required className="h-11 w-full" value={form.warehouse_id} onChange={(event) => set({ warehouse_id: event.target.value })}>{options.warehouses.map((one) => <NativeSelectOption key={one.id} value={one.id}>{one.name}</NativeSelectOption>)}</NativeSelect></div>
        <div className="grid content-start gap-1.5"><Label htmlFor="pos-paper">Receipt paper</Label><NativeSelect id="pos-paper" className="h-11 w-full" value={form.receipt_size} onChange={(event) => set({ receipt_size: event.target.value as "80mm" | "a4" })}><NativeSelectOption value="80mm">Small roll, 80 mm</NativeSelectOption><NativeSelectOption value="a4">A4</NativeSelectOption></NativeSelect></div>
        <Field label="Number of the fiscal machine" maxLength={60} hint="Leave empty when this till has none." value={form.fiscal_machine_number} onChange={(event) => set({ fiscal_machine_number: event.target.value })} />
        <Field label="Discount a cashier may give alone, %" type="number" min={0} max={100} step="any" hint="A manager approves more." value={form.discount} onChange={(event) => set({ discount: event.target.value })} />
        {serves && outlets.data?.length ? <div className="grid content-start gap-1.5"><Label htmlFor="pos-outlet">Tables of</Label><NativeSelect id="pos-outlet" className="h-11 w-full" value={form.outlet_id} onChange={(event) => set({ outlet_id: event.target.value })}><NativeSelectOption value="">All outlets</NativeSelectOption>{outlets.data.map((one) => <NativeSelectOption key={one.id} value={one.id}>{one.name}</NativeSelectOption>)}</NativeSelect></div> : null}
      </div>
      {register ? <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={form.is_active} onChange={(event) => set({ is_active: event.target.checked })} />This till is in use</label> : null}
      {!options.warehouses.length ? <Problem>Add a warehouse first, in Warehouse.</Problem> : null}
      <Problem>{error}</Problem>
      <div className="flex gap-2">{options.registers.length ? <Button type="button" variant="outline" className="h-12" onClick={onClose}>Cancel</Button> : null}<Button className="h-12" disabled={busy || !options.warehouses.length}>{busy ? "Saving…" : "Save the till"}</Button></div>
    </form>
  );
}
