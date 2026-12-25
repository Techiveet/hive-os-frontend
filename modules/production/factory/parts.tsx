"use client";

import { useDeferredValue, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { factoryApi, type FactoryGood } from "./api";

export const num = (value: number | string | null | undefined, digits = 4) => (value === null || value === undefined || value === "" ? "—" : new Intl.NumberFormat("en-ET", { maximumFractionDigits: digits }).format(Number(value)));
export const money = (value: number | string | null | undefined) => (value === null || value === undefined ? "—" : `ETB ${new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value))}`);
export const day = (value: string | null | undefined) => (value ? value.slice(0, 10) : "—");
export const words = (value: string) => { const text = value.replaceAll("_", " "); return text.charAt(0).toUpperCase() + text.slice(1); };
export const today = () => new Date().toLocaleDateString("en-CA");
export const failed = (fallback: string) => (error: unknown) => { toast.error(getErrorMessage(error, fallback)); };

export const orderStates: Record<string, string> = { draft: "Draft", scheduled: "Planned", released: "Released", in_progress: "In progress", on_hold: "On hold", completed: "Finished", cancelled: "Cancelled" };
export const lotStates: Record<string, string> = { pending: "Not tested yet", in_test: "Waiting for tests", released: "Released", quarantined: "Quarantined", rejected: "Rejected" };

export function StateBadge({ value, names }: { value: string; names: Record<string, string> }) {
  const bad = ["cancelled", "rejected", "quarantined", "on_hold", "failed", "recalled"].includes(value);
  const good = ["completed", "released", "passed", "active", "in_progress"].includes(value);
  return <Badge variant={bad ? "destructive" : good ? "secondary" : "outline"}>{names[value] ?? words(value)}</Badge>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="grid content-start gap-1 text-sm">{label}{children}{hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}</label>;
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) {
  return <label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} /><span>{children}</span></label>;
}

export function Panel({ title, about, action, children }: { title?: string; about?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-5">
      {title ? <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{title}</h2>{about ? <p className="max-w-prose text-sm text-muted-foreground">{about}</p> : null}</div>{action}</div> : null}
      {children}
    </section>
  );
}

export function Amount({ label, value, onChange, hint, required, max, min = 0 }: { label: string; value: string; onChange: (value: string) => void; hint?: string; required?: boolean; max?: number; min?: number }) {
  return <Field label={label} hint={hint}><Input type="number" inputMode="decimal" step="any" min={min} max={max} required={required} value={value} onChange={(event) => onChange(event.target.value)} /></Field>;
}

export function Choose({ label, value, onChange, empty, options, required, hint }: { label: string; value: string; onChange: (value: string) => void; empty?: string; options: [string | number, string][]; required?: boolean; hint?: string }) {
  return <Field label={label} hint={hint}><NativeSelect className="w-full" required={required} value={value} onChange={(event) => onChange(event.target.value)}>{empty !== undefined ? <NativeSelectOption value="">{empty}</NativeSelectOption> : null}{options.map(([key, name]) => <NativeSelectOption key={key} value={String(key)}>{name}</NativeSelectOption>)}</NativeSelect></Field>;
}

export function Pages({ page, last, onPage }: { page: number; last: number; onPage: (page: number) => void }) {
  if (last <= 1) return null;
  return <div className="flex items-center justify-end gap-3 text-sm"><Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>Page {page} of {last}<Button variant="outline" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Button></div>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-4">{items.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-medium tabular-nums">{value}</dd></div>)}</dl>;
}

/** Finds goods by name, code or barcode. A scanner ends with Enter and takes the first match. */
export function GoodPicker({ label, onPick }: { label: string; onPick: (good: FactoryGood) => void }) {
  const [text, setText] = useState("");
  const search = useDeferredValue(text.trim());
  const goods = useQuery({ queryKey: ["factory", "goods", search], queryFn: () => factoryApi.goods(search), enabled: search.length > 0, staleTime: 30_000 });
  const pick = (good: FactoryGood) => { onPick(good); setText(""); };
  async function first() {
    if (!text.trim()) return;
    const found = await factoryApi.goods(text.trim()).catch(() => []);
    if (found[0]) pick(found[0]); else toast.error("No goods with this name or code.");
  }
  return (
    <div className="max-w-xl space-y-2">
      <Field label={label}><Input type="search" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void first(); } }} /></Field>
      {search ? (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border" aria-label="Goods found">
          {goods.data?.map((good) => <li key={good.id}><button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => pick(good)}><span><span className="font-medium">{good.name}</span> <span className="text-muted-foreground">{good.stock_code || good.sku}</span></span><span className="shrink-0 tabular-nums text-muted-foreground">{num(good.quantity_on_hand)} {good.uom}</span></button></li>)}
          {goods.isPending ? <li className="p-3 text-sm" role="status">Searching…</li> : goods.data?.length === 0 ? <li className="p-3 text-sm">No goods with this name or code. Add the goods in Inventory first.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

export function AskFirst({ title, about, action, onYes, children }: { title: string; about: string; action: string; onYes: () => void; children: ReactNode }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{about}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Back</AlertDialogCancel><AlertDialogAction onClick={onYes}>{action}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  );
}
