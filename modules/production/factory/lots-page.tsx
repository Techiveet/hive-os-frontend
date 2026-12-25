"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, type LotExit, type LotSource, type Recall, type Trace } from "./api";
import { CheckResults } from "./check-form";
import { Amount, day, Facts, failed, Field, num, Panel, StateBadge } from "./parts";

export default function LotsPage() {
  const router = useRouter();
  const batch = useSearchParams().get("batch") ?? "";
  const [text, setText] = useState(batch);
  const may = usePermissions().hasAnyPermission(["release_production_batches", "manage_production"]);
  const trace = useQuery({ queryKey: ["factory", "lot", batch], queryFn: () => factoryApi.trace(batch), enabled: batch !== "", retry: false });
  const look = (lot: string) => { setText(lot); router.push(`/dashboard/production/traceability?batch=${encodeURIComponent(lot)}`); };
  return (
    <ProductionShell title="Lots and recalls" description="Follow a lot back to the materials it was made from and forward to the customers who have it.">
      <Panel><form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (text.trim()) look(text.trim()); }}><div className="min-w-0 flex-1 sm:max-w-md"><Field label="Lot number of a product or a material"><Input type="search" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} /></Field></div><Button>Follow</Button></form></Panel>
      {batch ? trace.isError ? <Panel><p role="alert">{getErrorMessage(trace.error, "No lot has this number.")}</p></Panel> : !trace.data ? <p role="status">Following the lot…</p> : <Lot trace={trace.data} may={may} onLook={look} /> : null}
      <Recalls may={may} />
    </ProductionShell>
  );
}

function Lot({ trace, may, onLook }: { trace: Trace; may: boolean; onLook: (lot: string) => void }) {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { lot } = trace;
  const recall = useMutation({ mutationFn: () => factoryApi.recall({ good_id: lot.good_id, batch_number: lot.batch_number, reason }), onSuccess: (made) => { setAsking(false); setReason(""); void client.invalidateQueries({ queryKey: ["factory"] }); toast.success(`${made.number}: ${made.lots.length} lots are blocked.`); }, onError: failed("The recall could not be started.") });
  return (
    <>
      <Panel title={lot.name} about={`Lot ${lot.batch_number}`} action={<div className="flex items-center gap-2">{lot.status ? <StateBadge value={lot.status === "recalled" ? "recalled" : lot.qa_status ?? lot.status} names={{}} /> : null}{may && trace.recall?.status !== "open" ? <Button variant="destructive" onClick={() => setAsking(true)}>Recall</Button> : null}</div>}>
        <Facts items={[["Made or received", lot.quantity_made > 0 ? `${num(lot.quantity_made)} ${lot.unit}` : "—"], ["Made on", day(lot.made)], ["Expires", day(lot.expires)], ["Orders", lot.orders.length ? lot.orders.map((order) => <Link key={order.id} className="mr-2 underline underline-offset-4" href={`/dashboard/production/orders?order=${order.id}`}>{order.order_number}</Link>) : "—"]]} />
        {trace.recall?.status === "open" ? <p role="alert" className="font-medium text-destructive">This lot is being recalled: {trace.recall.reason}</p> : null}
        {asking ? <form className="space-y-3 rounded-lg border border-destructive p-4" onSubmit={(event) => { event.preventDefault(); recall.mutate(); }}><p className="max-w-prose text-sm">From this moment nothing of this lot, or of any product it went into{trace.went_into.length ? ` (${trace.went_into.length} lots)` : ""}, can be sold, reserved or used.</p><Field label="Why"><Textarea required rows={2} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} /></Field><div className="flex gap-3"><Button variant="destructive" disabled={recall.isPending}>Start the recall</Button><Button type="button" variant="outline" onClick={() => setAsking(false)}>Back</Button></div></form> : null}
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Made from">{trace.made_from.length ? <Sources rows={trace.made_from} onLook={onLook} /> : <p className="text-sm text-muted-foreground">Nothing was recorded. This is a material, or an older lot.</p>}</Panel>
        <Panel title="Went into">{trace.went_into.length ? <ul className="divide-y text-sm">{trace.went_into.map((row) => <li key={`${row.good_id}-${row.batch_number}`} className="flex flex-wrap items-center justify-between gap-2 py-1"><span>{row.name}</span><button type="button" className="min-h-11 underline underline-offset-4" onClick={() => onLook(row.batch_number)}>Lot {row.batch_number}</button></li>)}</ul> : <p className="text-sm text-muted-foreground">It was not used to make anything else.</p>}</Panel>
        <Panel title="In the store now">{trace.where_now.length ? <ul className="text-sm">{trace.where_now.map((row, index) => <li key={index} className="flex justify-between py-1.5"><span>{row.warehouse}, {row.place}</span><span className="tabular-nums">{num(row.quantity)} {lot.unit}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing is left.</p>}</Panel>
        <Panel title="Left the store">{trace.left.length ? <Exits rows={trace.left} unit={lot.unit} /> : <p className="text-sm text-muted-foreground">Nothing has left yet.</p>}</Panel>
      </div>
      {trace.checks.length ? <Panel title="Tests"><ul className="space-y-4">{trace.checks.map((check) => <li key={check.id} className="space-y-1"><p className="flex flex-wrap items-center gap-2 font-medium">{check.number} {check.plan_name}<StateBadge value={check.result} names={{}} /></p><CheckResults check={check} /></li>)}</ul></Panel> : null}
    </>
  );
}

function Sources({ rows, onLook }: { rows: LotSource[]; onLook: (lot: string) => void }) {
  return <ul className="space-y-2 text-sm">{rows.map((row) => <li key={`${row.good_id}-${row.batch_number}`} className="border-l-2 pl-3"><p><span className="font-medium">{row.name}</span> <span className="tabular-nums">{num(row.quantity)} {row.unit}</span></p><p className="text-muted-foreground">{row.batch_number ? <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => onLook(row.batch_number!)}>Lot {row.batch_number}</button> : "No lot number"}{[row.supplier, row.received ? `received ${row.received}` : null, row.expires ? `expires ${row.expires}` : null].filter(Boolean).map((text) => `, ${text}`).join("")}</p>{row.made_from.length ? <Sources rows={row.made_from} onLook={onLook} /> : null}</li>)}</ul>;
}

function Exits({ rows, unit }: { rows: LotExit[]; unit: string }) {
  return <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>To</TableHead><TableHead>Document</TableHead><TableHead className="text-right">Quantity</TableHead></TableRow></TableHeader><TableBody>{rows.map((row, index) => <TableRow key={index}><TableCell className="tabular-nums">{day(row.date)}</TableCell><TableCell>{row.party ?? "Not known"}{row.phone ? <a className="block underline underline-offset-4" href={`tel:${row.phone}`}>{row.phone}</a> : null}</TableCell><TableCell>{row.document}</TableCell><TableCell className="text-right tabular-nums">{num(row.quantity)} {unit}</TableCell></TableRow>)}</TableBody></Table>;
}

function Recalls({ may }: { may: boolean }) {
  const list = useQuery({ queryKey: ["factory", "recalls"], queryFn: factoryApi.recalls });
  if (!list.data?.length) return null;
  return <Panel title="Recalls"><ul className="divide-y">{list.data.map((recall) => <RecallRow key={recall.id} recall={recall} may={may} />)}</ul></Panel>;
}

function RecallRow({ recall, may }: { recall: Recall; may: boolean }) {
  const client = useQueryClient();
  const [closing, setClosing] = useState({ returned_quantity: "", outcome: "" });
  const close = useMutation({ mutationFn: () => factoryApi.closeRecall(recall.id, { returned_quantity: Number(closing.returned_quantity) || 0, outcome: closing.outcome }), onSuccess: () => { void client.invalidateQueries({ queryKey: ["factory"] }); toast.success("The recall is closed."); }, onError: failed("The recall could not be closed.") });
  const out = recall.lots.reduce((sum, lot) => sum + lot.out, 0);
  return (
    <li className="py-3"><details><summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3"><span><span className="font-medium">{recall.number}</span> {recall.good?.name}, lot {recall.batch_number}<span className="block text-sm text-muted-foreground">{day(recall.created_at)}, {recall.lots.length} lots, {num(out)} already out</span></span><StateBadge value={recall.status === "open" ? "recalled" : "completed"} names={{ recalled: "Open", completed: "Closed" }} /></summary>
      <div className="space-y-4 py-3"><p className="max-w-prose text-sm">{recall.reason}</p>
        {recall.lots.map((lot) => <div key={`${lot.good_id}-${lot.batch_number}`} className="space-y-2 rounded-lg border p-4"><p className="font-medium">{lot.name}, lot {lot.batch_number}</p><p className="text-sm">{num(lot.in_store)} {lot.unit} in the store, {num(lot.out)} {lot.unit} out</p>{lot.left.length ? <Exits rows={lot.left} unit={lot.unit} /> : null}</div>)}
        {recall.status === "closed" ? <p className="text-sm">{num(recall.returned_quantity)} came back. {recall.outcome}</p> : may ? <form className="grid gap-3 sm:max-w-xl" onSubmit={(event) => { event.preventDefault(); close.mutate(); }}><Amount label="How much came back" required value={closing.returned_quantity} onChange={(returned_quantity) => setClosing((now) => ({ ...now, returned_quantity }))} /><Field label="What was found and done" hint="The lots stay blocked. Write them off with a store voucher."><Textarea required rows={2} maxLength={2000} value={closing.outcome} onChange={(event) => setClosing((now) => ({ ...now, outcome: event.target.value }))} /></Field><Button className="justify-self-start" disabled={close.isPending}>Close the recall</Button></form> : null}
      </div></details></li>
  );
}
