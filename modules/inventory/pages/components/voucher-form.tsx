"use client";

import { useDeferredValue, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/errors";
import { storeApi, type StoreGood, type StoreOptions, type Voucher, type VoucherKind, type VoucherLine } from "@/modules/inventory/api/store";

type Line = {
  key: string; good: StoreGood; source_line_id: number | null; uom: string; quantity: string; rejected_quantity: string; reject_reason: string;
  unit_cost: string; batch_number: string; expiry_date: string; serials: string; note: string; limit?: number;
};
let next = 0;
const blank = (good: StoreGood): Line => ({ key: `new-${next++}`, good, source_line_id: null, uom: good.uom, quantity: "", rejected_quantity: "", reject_reason: "", unit_cost: "", batch_number: "", expiry_date: "", serials: "", note: "" });
const saved = (line: VoucherLine): Line => ({
  ...blank(line.good!), source_line_id: line.source_line_id, uom: line.entered_uom ?? line.good!.uom, quantity: String(line.entered_quantity),
  rejected_quantity: line.rejected_quantity ? String(line.rejected_quantity / (line.entered_uom === line.good!.purchase_uom && line.entered_uom !== line.good!.uom ? Number(line.good!.conversion_factor) || 1 : 1)) : "",
  reject_reason: line.reject_reason ?? "", unit_cost: line.unit_cost === null ? "" : String(line.unit_cost * (line.entered_uom === line.good!.purchase_uom && line.entered_uom !== line.good!.uom ? Number(line.good!.conversion_factor) || 1 : 1)),
  batch_number: line.batch_number ?? "", expiry_date: line.expiry_date ?? "", serials: (line.serials ?? []).join("\n"), note: line.note ?? "",
});
/** What is still open on the voucher this one is made from. */
const continued = (line: VoucherLine, kind: VoucherKind): Line => {
  const open = Math.max(0, line.quantity - line.issued_quantity);
  return { ...blank(line.good!), source_line_id: line.id, quantity: kind === "return" ? "" : String(open), limit: open };
};

export function VoucherForm({ kind, voucher, from, options, onSaved, onCancel }: { kind: VoucherKind; voucher?: Voucher; from?: Voucher; options: StoreOptions; onSaved: (voucher: Voucher) => void; onCancel: () => void }) {
  const id = useId();
  const client = useQueryClient();
  const base = voucher ?? from;
  const [head, setHead] = useState({
    voucher_date: voucher?.voucher_date ?? new Date().toLocaleDateString("en-CA"), warehouse_id: String(base?.warehouse_id ?? options.warehouses[0]?.id ?? ""), location_id: String(voucher?.location_id ?? ""), to_location_id: String(voucher?.to_location_id ?? ""),
    party: base?.party ?? "", person: voucher?.person ?? "", purpose: voucher?.purpose ?? (kind === "issue" ? "department" : ""), reference: voucher?.reference ?? "", vehicle: voucher?.vehicle ?? "", notes: voucher?.notes ?? "",
    vat_applies: voucher?.vat_applies ?? false, in_transit: voucher?.in_transit ?? false,
  });
  const [lines, setLines] = useState<Line[]>(() => voucher ? voucher.lines.filter((line) => line.good).map(saved) : from ? from.lines.filter((line) => line.good && line.quantity > line.issued_quantity).map((line) => continued(line, kind)) : []);
  const [costs, setCosts] = useState<{ label: string; amount: string }[]>(voucher?.extra_costs?.map((cost) => ({ label: cost.label, amount: String(cost.amount) })) ?? []);
  const set = (change: Partial<typeof head>) => setHead((now) => ({ ...now, ...change }));
  const change = (key: string, value: Partial<Line>) => setLines((now) => now.map((line) => (line.key === key ? { ...line, ...value } : line)));
  const store = options.warehouses.find((warehouse) => String(warehouse.id) === head.warehouse_id);
  const other = options.warehouses.flatMap((warehouse) => warehouse.locations.map((place) => ({ ...place, warehouse })));
  const destination = other.find((place) => String(place.id) === head.to_location_id);
  const between = kind === "transfer" && destination && String(destination.warehouse.id) !== head.warehouse_id;
  const incoming = kind === "receipt" || kind === "return";
  const purposes = options.purposes[kind];
  const ownUse = kind === "issue" && options.own_use.includes(head.purpose);

  const save = useMutation({
    mutationFn: () => storeApi.save(voucher?.id ?? null, {
      ...head, kind, warehouse_id: Number(head.warehouse_id), location_id: Number(head.location_id) || null, to_location_id: kind === "transfer" ? Number(head.to_location_id) || null : null,
      source_voucher_id: voucher?.source_voucher_id ?? from?.id ?? null, purpose: head.purpose || null, vat_applies: ownUse && head.vat_applies, in_transit: Boolean(between) && head.in_transit,
      extra_costs: kind === "receipt" ? costs.filter((cost) => cost.label && Number(cost.amount) > 0).map((cost) => ({ ...cost, amount: Number(cost.amount) })) : null,
      lines: lines.filter((line) => Number(line.quantity) > 0).map((line) => ({
        good_id: line.good.id, source_line_id: line.source_line_id, uom: line.uom, quantity: Number(line.quantity), rejected_quantity: Number(line.rejected_quantity) || 0, reject_reason: line.reject_reason || null,
        unit_cost: line.unit_cost === "" ? null : Number(line.unit_cost), batch_number: line.batch_number || null, expiry_date: line.expiry_date || null, serials: line.serials.split(/[\n,]/).map((serial) => serial.trim()).filter(Boolean), note: line.note || null,
      })),
    }),
    onSuccess: (result) => { client.setQueryData(["store", "voucher", result.id], result); void client.invalidateQueries({ queryKey: ["store", "vouchers"] }); toast.success(`${result.number} is saved.`); onSaved(result); },
    onError: (error) => toast.error(getErrorMessage(error, "The voucher could not be saved.")),
  });

  if (options.warehouses.length === 0) return <p className="rounded-xl border bg-card p-5">Add a warehouse and its places first, under Warehouse.</p>;

  return (
    <form className="space-y-6 rounded-xl border bg-card p-5 text-card-foreground" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div><h2 className="text-xl font-semibold">{options.kinds[kind]}</h2>{from ? <p className="text-sm text-muted-foreground">From {from.number}</p> : null}</div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Labelled label="Date"><Input type="date" required max={new Date().toLocaleDateString("en-CA")} value={head.voucher_date} onChange={(event) => set({ voucher_date: event.target.value })} /></Labelled>
        <Labelled label={kind === "transfer" ? "From store" : "Store"}><NativeSelect required value={head.warehouse_id} onChange={(event) => set({ warehouse_id: event.target.value, location_id: "" })}>{options.warehouses.map((warehouse) => <NativeSelectOption key={warehouse.id} value={String(warehouse.id)}>{warehouse.name}</NativeSelectOption>)}</NativeSelect></Labelled>
        {kind !== "requisition" ? <Labelled label={incoming ? "Put them in" : "Take them from"}><NativeSelect value={head.location_id} onChange={(event) => set({ location_id: event.target.value })}><NativeSelectOption value="">{incoming ? "The usual place of each good" : "Wherever the oldest lot is"}</NativeSelectOption>{store?.locations.map((place) => <NativeSelectOption key={place.id} value={String(place.id)}>{place.name && place.name !== place.code ? `${place.code}, ${place.name}` : place.code}</NativeSelectOption>)}</NativeSelect></Labelled> : null}
        {kind === "transfer" ? <Labelled label="To"><NativeSelect required value={head.to_location_id} onChange={(event) => set({ to_location_id: event.target.value })}><NativeSelectOption value="">Choose a place</NativeSelectOption>{other.map((place) => <NativeSelectOption key={place.id} value={String(place.id)}>{place.warehouse.name}, {place.name || place.code}</NativeSelectOption>)}</NativeSelect></Labelled> : null}
        {purposes ? <Labelled label={kind === "write_off" ? "Why" : "For"}><NativeSelect required value={head.purpose} onChange={(event) => set({ purpose: event.target.value, vat_applies: options.own_use.includes(event.target.value) && options.vat_registered })}><NativeSelectOption value="">Choose a reason</NativeSelectOption>{Object.entries(purposes).map(([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}</NativeSelect></Labelled> : null}
        {kind !== "transfer" && kind !== "write_off" ? <Labelled label={kind === "receipt" || kind === "supplier_return" ? "Supplier" : "Department or person"}><Input maxLength={200} value={head.party} onChange={(event) => set({ party: event.target.value })} /></Labelled> : null}
        <Labelled label={incoming ? "Delivered by" : "Taken by"}><Input maxLength={200} value={head.person} onChange={(event) => set({ person: event.target.value })} /></Labelled>
        <Labelled label={kind === "receipt" ? "Supplier invoice or delivery note" : "Reference"}><Input maxLength={120} value={head.reference} onChange={(event) => set({ reference: event.target.value })} /></Labelled>
        {["receipt", "transfer", "supplier_return"].includes(kind) ? <Labelled label="Vehicle"><Input maxLength={120} value={head.vehicle} onChange={(event) => set({ vehicle: event.target.value })} /></Labelled> : null}
      </div>
      {between ? <label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={head.in_transit} onCheckedChange={(value) => set({ in_transit: value === true })} />Keep the goods on the way until {destination.warehouse.name} confirms them</label> : null}
      {ownUse && options.vat_registered ? <label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={head.vat_applies} onCheckedChange={(value) => set({ vat_applies: value === true })} />VAT was reclaimed on these goods, so it is owed again</label> : null}

      <fieldset className="space-y-4">
        <legend className="font-semibold">Goods</legend>
        {!from ? <GoodPicker onPick={(good) => setLines((now) => [...now, blank(good)])} /> : null}
        <ul className="space-y-4">
          {lines.map((line) => (
            <li key={line.key} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <p><span className="font-medium">{line.good.name}</span> <span className="text-sm text-muted-foreground">{line.good.stock_code || line.good.sku}{line.limit !== undefined ? `, up to ${line.limit} ${line.good.uom}` : ""}</span></p>
                <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove ${line.good.name}`} onClick={() => setLines((now) => now.filter((row) => row.key !== line.key))}><Trash2 aria-hidden="true" /></Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Labelled label={kind === "receipt" ? "Arrived" : "Quantity"}><Input type="number" min="0" step="any" inputMode="decimal" required={!from} value={line.quantity} onChange={(event) => change(line.key, { quantity: event.target.value })} /></Labelled>
                <Labelled label="Unit">{line.good.purchase_uom && line.good.purchase_uom !== line.good.uom ? <NativeSelect value={line.uom} onChange={(event) => change(line.key, { uom: event.target.value })}><NativeSelectOption value={line.good.uom}>{line.good.uom}</NativeSelectOption><NativeSelectOption value={line.good.purchase_uom}>{line.good.purchase_uom} ({Number(line.good.conversion_factor)} {line.good.uom})</NativeSelectOption></NativeSelect> : <Input value={line.good.uom} disabled />}</Labelled>
                {kind === "receipt" ? <><Labelled label="Price of one unit"><Input type="number" min="0" step="any" inputMode="decimal" value={line.unit_cost} onChange={(event) => change(line.key, { unit_cost: event.target.value })} /></Labelled><Labelled label="Rejected"><Input type="number" min="0" step="any" inputMode="decimal" value={line.rejected_quantity} onChange={(event) => change(line.key, { rejected_quantity: event.target.value })} /></Labelled></> : null}
                {Number(line.rejected_quantity) > 0 ? <Labelled label="Why rejected"><Input required maxLength={300} value={line.reject_reason} onChange={(event) => change(line.key, { reject_reason: event.target.value })} /></Labelled> : null}
                {line.good.track_batches && kind !== "requisition" ? <Labelled label={incoming ? "Batch number" : "Batch (first to expire if empty)"}><Input required={incoming} maxLength={100} value={line.batch_number} onChange={(event) => change(line.key, { batch_number: event.target.value })} /></Labelled> : null}
                {line.good.track_expiry && incoming ? <Labelled label="Expiry date"><Input type="date" required={kind === "receipt"} value={line.expiry_date} onChange={(event) => change(line.key, { expiry_date: event.target.value })} /></Labelled> : null}
                {line.good.track_serials && kind !== "requisition" ? <Labelled label="Serial numbers, one per line"><Textarea required rows={3} value={line.serials} onChange={(event) => change(line.key, { serials: event.target.value })} /></Labelled> : null}
                <Labelled label="Note"><Input maxLength={300} value={line.note} onChange={(event) => change(line.key, { note: event.target.value })} /></Labelled>
              </div>
            </li>
          ))}
        </ul>
      </fieldset>

      {kind === "receipt" ? (
        <fieldset className="space-y-3">
          <legend className="font-semibold">Costs of bringing the goods in</legend>
          <p className="max-w-prose text-sm text-muted-foreground">Freight, customs duty, insurance or loading. They are shared among the goods by value and become part of their cost.</p>
          {costs.map((cost, index) => (
            <div key={index} className="grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
              <Labelled label="Cost"><Input required list={`${id}-costs`} maxLength={120} value={cost.label} onChange={(event) => setCosts((now) => now.map((row, at) => (at === index ? { ...row, label: event.target.value } : row)))} /></Labelled>
              <Labelled label="Amount (ETB)"><Input required type="number" min="0" step="any" value={cost.amount} onChange={(event) => setCosts((now) => now.map((row, at) => (at === index ? { ...row, amount: event.target.value } : row)))} /></Labelled>
              <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Remove this cost" onClick={() => setCosts((now) => now.filter((_, at) => at !== index))}><Trash2 aria-hidden="true" /></Button>
            </div>
          ))}
          <datalist id={`${id}-costs`}>{["Freight", "Customs duty", "Insurance", "Loading and unloading"].map((name) => <option key={name} value={name} />)}</datalist>
          <Button type="button" variant="outline" onClick={() => setCosts((now) => [...now, { label: "", amount: "" }])}><Plus aria-hidden="true" />Add a cost</Button>
        </fieldset>
      ) : null}
      <Labelled label="Notes"><Textarea maxLength={2000} rows={2} value={head.notes} onChange={(event) => set({ notes: event.target.value })} /></Labelled>
      <div className="flex flex-wrap gap-3"><Button disabled={save.isPending || !lines.some((line) => Number(line.quantity) > 0)}>{save.isPending ? "Saving…" : "Save voucher"}</Button><Button type="button" variant="outline" onClick={onCancel}>Back</Button></div>
    </form>
  );
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid content-start gap-1 text-sm">{label}{children}</label>;
}

/** Finds goods by name, code or barcode; a scanner ends with Enter and adds the first match. */
export function GoodPicker({ onPick, label = "Add goods by name, code or barcode" }: { onPick: (good: StoreGood) => void; label?: string }) {
  const [text, setText] = useState("");
  const search = useDeferredValue(text.trim());
  const goods = useQuery({ queryKey: ["store", "goods", search], queryFn: () => storeApi.goods(search), enabled: search.length > 0, staleTime: 30_000 });
  const pick = (good: StoreGood) => { onPick(good); setText(""); };

  async function first() {
    if (!text.trim()) return;
    const found = await storeApi.goods(text.trim()).catch(() => []);
    if (found[0]) pick(found[0]); else toast.error("No goods with this name or code.");
  }

  return (
    <div className="max-w-xl space-y-2">
      <label className="grid gap-1 text-sm">{label}<Input type="search" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void first(); } }} /></label>
      {search ? (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border" aria-label="Goods found">
          {goods.data?.map((good) => <li key={good.id}><button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => pick(good)}><span><span className="font-medium">{good.name}</span> <span className="text-muted-foreground">{good.stock_code || good.sku}</span></span><span className="tabular-nums text-muted-foreground">{Number(good.quantity_on_hand)} {good.uom}</span></button></li>)}
          {goods.isPending ? <li className="p-3 text-sm" role="status">Searching…</li> : goods.data?.length === 0 ? <li className="p-3 text-sm">No goods with this name or code.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
