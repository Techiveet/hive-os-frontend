"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, useFactory, type FactoryGood, type FactoryOptions, type ItemSetting, type Shift } from "./api";
import { Amount, Check, Choose, failed, Field, GoodPicker, Panel } from "./parts";

export default function FactorySettingsPage() {
  const options = useFactory();
  const manager = usePermissions().hasAnyPermission(["manage_production"]);
  return (
    <ProductionShell title="Factory setup" description="What kind of factory this is, its shifts, and what each product needs to be planned, tested and taxed.">
      {options.isError ? <p role="alert">{getErrorMessage(options.error, "The setup could not be opened.")}</p> : !options.data ? <p role="status">Loading…</p> : <>
        <FactoryForm key={options.data.factory.type ?? "none"} options={options.data} may={manager} />
        <Shifts shifts={options.data.shifts} />
        <ProductForm />
      </>}
    </ProductionShell>
  );
}

function FactoryForm({ options, may }: { options: FactoryOptions; may: boolean }) {
  const client = useQueryClient();
  const [type, setType] = useState(options.factory.type ?? "");
  const [deposits, setDeposits] = useState(options.factory.book_deposits);
  const [starter, setStarter] = useState(options.factory.type === null);
  const save = useMutation({ mutationFn: () => factoryApi.setup({ type, book_deposits: deposits, starter }), onSuccess: () => { setStarter(false); void client.invalidateQueries({ queryKey: ["factory"] }); void client.invalidateQueries({ queryKey: ["production"] }); toast.success("The factory is set up."); }, onError: failed("The setup could not be saved.") });
  return (
    <Panel title="Kind of factory" about="It decides which screens are shown and which work centres and tests the start is made with. You can change all of them later.">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div className="max-w-md"><Choose label="This factory makes" required value={type} onChange={setType} empty="Choose" options={Object.entries(options.types)} /></div>
        <div><Check checked={starter} onChange={setStarter}>Add the usual work centres, shifts and tests for it. Only what is missing is added.</Check><Check checked={deposits} onChange={setDeposits}>Write deposits for jars, bottles and crates in the books, as money owed to customers</Check></div>
        {may ? <Button disabled={save.isPending || !type}>{save.isPending ? "Saving…" : "Save"}</Button> : <p className="text-sm text-muted-foreground">Only the production manager can change this.</p>}
      </form>
    </Panel>
  );
}

function Shifts({ shifts }: { shifts: Shift[] }) {
  const client = useQueryClient();
  const may = usePermissions().hasAnyPermission(["manage_production_orders", "manage_production"]);
  const [editing, setEditing] = useState<{ id: number | null; name: string; starts_at: string; ends_at: string; break_minutes: string; is_active: boolean } | null>(null);
  const save = useMutation({ mutationFn: () => factoryApi.saveShift(editing!.id, { ...editing, break_minutes: Number(editing!.break_minutes) || 0 }), onSuccess: () => { setEditing(null); void client.invalidateQueries({ queryKey: ["factory", "options"] }); }, onError: failed("The shift could not be saved.") });
  return (
    <Panel title="Shifts" action={may ? <Button variant="outline" onClick={() => setEditing({ id: null, name: "", starts_at: "08:00", ends_at: "17:00", break_minutes: "60", is_active: true })}>Add a shift</Button> : null}>
      <ul className="divide-y">{shifts.map((shift) => <li key={shift.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span><span className="font-medium">{shift.name}</span> <span className="tabular-nums">{shift.starts_at.slice(0, 5)} to {shift.ends_at.slice(0, 5)}</span>, {shift.break_minutes} min break</span>{may ? <Button variant="ghost" onClick={() => setEditing({ ...shift, starts_at: shift.starts_at.slice(0, 5), ends_at: shift.ends_at.slice(0, 5), break_minutes: String(shift.break_minutes) })}>Change</Button> : null}</li>)}</ul>
      {editing ? <form className="grid gap-3 rounded-lg border p-4 sm:grid-cols-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <Field label="Name"><Input required maxLength={80} value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></Field><Field label="Starts"><Input type="time" required value={editing.starts_at} onChange={(event) => setEditing({ ...editing, starts_at: event.target.value })} /></Field><Field label="Ends"><Input type="time" required value={editing.ends_at} onChange={(event) => setEditing({ ...editing, ends_at: event.target.value })} /></Field><Amount label="Break (minutes)" value={editing.break_minutes} onChange={(break_minutes) => setEditing({ ...editing, break_minutes })} />
        <div className="sm:col-span-4"><Check checked={editing.is_active} onChange={(is_active) => setEditing({ ...editing, is_active })}>In use</Check><div className="flex gap-3"><Button disabled={save.isPending}>Save shift</Button><Button type="button" variant="outline" onClick={() => setEditing(null)}>Back</Button></div></div>
      </form> : null}
    </Panel>
  );
}

function ProductForm() {
  const [good, setGood] = useState<FactoryGood | null>(null);
  const query = useQuery({ queryKey: ["factory", "item", good?.id], queryFn: () => factoryApi.item(good!.id), enabled: good !== null, gcTime: 0 });
  return (
    <Panel title="One product" about="How it is planned, whether its lots wait for a release, what is printed on its papers and what excise it carries.">
      {good ? <p className="flex flex-wrap items-center gap-3"><span className="font-medium">{good.name}</span><Button variant="outline" onClick={() => setGood(null)}>Choose another product</Button></p> : <GoodPicker label="Product or material, by name, code or barcode" onPick={setGood} />}
      {good && query.data ? <ItemForm key={good.id} good={good} setting={query.data} /> : null}
    </Panel>
  );
}

function ItemForm({ good, setting }: { good: FactoryGood; setting: ItemSetting }) {
  const client = useQueryClient();
  const may = usePermissions().hasAnyPermission(["manage_bom", "manage_production_boms", "manage_production"]);
  const text = (value: number | string | null | undefined) => (value === null || value === undefined ? "" : typeof value === "string" && value !== "" && !Number.isNaN(Number(value)) ? String(Number(value)) : String(value));
  const [form, setForm] = useState({ supply: setting.supply, lead_time_days: text(setting.lead_time_days), lot_size: text(setting.lot_size), litres_per_unit: text(setting.litres_per_unit), ex_factory_price: text(setting.ex_factory_price), excise_percent: text(setting.excise_percent), excise_per_litre: text(setting.excise_per_litre), standard_code: setting.standard_code ?? "", registration_number: setting.registration_number ?? "", storage_note: setting.storage_note ?? "" });
  const [release, setRelease] = useState(Boolean(setting.needs_release));
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));
  const save = useMutation({ mutationFn: () => factoryApi.saveItem(good.id, { ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value === "" ? null : value])), needs_release: release }), onSuccess: () => { void client.invalidateQueries({ queryKey: ["factory", "item"] }); toast.success(`${good.name} is saved.`); }, onError: failed("The product could not be saved.") });
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Choose label="It is" value={form.supply} onChange={(supply) => set({ supply: supply as ItemSetting["supply"] })} options={[["make", "Made here"], ["buy", "Bought"]]} />
        <Amount label="Days to make or get it" max={730} value={form.lead_time_days} onChange={(lead_time_days) => set({ lead_time_days })} />
        <Amount label={`Lot size (${good.uom})`} value={form.lot_size} onChange={(lot_size) => set({ lot_size })} hint="Planned orders are rounded up to this." />
        <Field label="Ethiopian Standard" hint="Printed on the quality certificate"><Input maxLength={80} value={form.standard_code} onChange={(event) => set({ standard_code: event.target.value })} /></Field>
        <Field label="Registration or certificate number" hint="For example from EFDA"><Input maxLength={120} value={form.registration_number} onChange={(event) => set({ registration_number: event.target.value })} /></Field>
        <Field label="How to store it"><Input maxLength={300} value={form.storage_note} onChange={(event) => set({ storage_note: event.target.value })} /></Field>
        <Amount label="Ex-factory price without VAT (ETB)" value={form.ex_factory_price} onChange={(ex_factory_price) => set({ ex_factory_price })} />
        <Amount label="Excise (%)" max={500} value={form.excise_percent} onChange={(excise_percent) => set({ excise_percent })} hint="Take the rate from the current excise schedule." />
        <Amount label="Excise for one litre (ETB)" value={form.excise_per_litre} onChange={(excise_per_litre) => set({ excise_per_litre })} />
        <Amount label={`Litres in one ${good.uom}`} value={form.litres_per_unit} onChange={(litres_per_unit) => set({ litres_per_unit })} />
      </div>
      <Check checked={release} onChange={setRelease}>A finished lot waits for quality before it can be sold</Check>
      {may ? <Button disabled={save.isPending}>{save.isPending ? "Saving…" : "Save product"}</Button> : null}
    </form>
  );
}
