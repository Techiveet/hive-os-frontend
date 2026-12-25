"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { cents, money, newId, pos, printPdf, when, type Conflict, type Options, type Shift } from "./api";
import { ApprovalFields, approvalBody, Field, Money, noApproval, Problem, ReportView } from "./parts";
import { useUnsent } from "./offline";

export function OpenShift({ options }: { options: Options }) {
  const client = useQueryClient();
  const free = options.registers.filter((one) => one.is_active);
  const [register, setRegister] = useState(free.find((one) => !one.busy_with)?.id ?? 0), [float, setFloat] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await pos.openShift({ register_id: register, opening_float: Number(float || 0) }); await client.invalidateQueries({ queryKey: ["pos"] }); } catch (failure) { setError(getErrorMessage(failure, "The shift could not be opened.")); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="mx-auto w-full max-w-lg space-y-5 rounded-xl border bg-card p-6">
      <div><h2 className="text-xl font-semibold">Open your shift</h2><p className="text-sm text-muted-foreground">Count the money in the drawer before the first customer.</p></div>
      <fieldset className="grid gap-2"><legend className="mb-1.5 text-sm font-medium">Till</legend>
        {free.map((one) => <label key={one.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-4 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:disabled]:opacity-60"><input type="radio" name="register" className="size-5" checked={register === one.id} disabled={Boolean(one.busy_with)} onChange={() => setRegister(one.id)} /><span><span className="block font-medium">{one.name}</span><span className="text-sm text-muted-foreground">{one.busy_with ? `In use by ${one.busy_with}` : one.warehouse?.name}</span></span></label>)}
      </fieldset>
      <Money label="Cash in the drawer (ETB)" type="number" min={0} step="0.01" required value={float} onChange={(event) => setFloat(event.target.value)} />
      <Problem>{error}</Problem>
      <Button className="h-14 w-full text-lg" disabled={busy || !register}>{busy ? "Opening…" : "Start selling"}</Button>
    </form>
  );
}

const states = { open: "Open", pending_approval: "Difference to accept", closed: "Closed" };
const notes = [200, 100, 50, 10, 5, 1];

export function Shifts({ options }: { options: Options }) {
  const client = useQueryClient(), scope = ["pos", getWorkspaceScopeKey()] as const;
  const [doing, setDoing] = useState<"cash" | "close" | null>(null), [chosen, setChosen] = useState<number | null>(null);
  const mine = options.shift;
  const now = useQuery({ queryKey: [...scope, "shift", mine?.id], queryFn: () => pos.shift(mine!.id), enabled: Boolean(mine) });
  const past = useQuery({ queryKey: [...scope, "shifts"], queryFn: pos.shifts });
  const conflicts = useQuery({ queryKey: [...scope, "conflicts"], queryFn: pos.conflicts });
  const refresh = () => { setDoing(null); void client.invalidateQueries({ queryKey: ["pos"] }); };
  const print = (id: number, paper: "80mm" | "a4") => void printPdf(`shifts/${id}/pdf`, paper).catch((failure) => toast.error(getErrorMessage(failure, "The report could not be printed.")));
  return (
    <div className="space-y-8">
      {mine ? (
        <section className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
          <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">{mine.register.name}, shift {mine.z_number}</h2><p className="text-sm text-muted-foreground">Open since {when(mine.opened_at)}</p></div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" className="h-11" onClick={() => setDoing("cash")}>Cash in or out</Button><Button variant="outline" className="h-11" onClick={() => print(mine.id, "80mm")}>Print X report</Button><Button className="h-11" onClick={() => setDoing("close")}>Close the shift</Button></div></header>
          {now.data ? <ReportView report={now.data.summary} /> : <p role="status">{now.isError ? getErrorMessage(now.error) : "Adding up…"}</p>}
        </section>
      ) : null}
      {conflicts.data?.length ? <Conflicts rows={conflicts.data} canApprove={options.can_approve} onSettled={refresh} /> : null}
      <section className="space-y-3"><h2 className="text-lg font-semibold">{options.can_approve ? "All shifts" : "My shifts"}</h2>
        {past.isError ? <Problem>{getErrorMessage(past.error, "The shifts could not be loaded.")}</Problem> : null}
        <ul className="divide-y rounded-xl border bg-card">
          {past.data?.filter((one) => one.id !== mine?.id).map((one) => (
            <li key={one.id}><button type="button" className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" onClick={() => setChosen(one.id)}><span><span className="block font-medium">{one.register.name}, shift {one.z_number}</span><span className="text-sm text-muted-foreground">{one.cashier_name}, {when(one.opened_at)}</span></span>
              <span className="text-right">{one.status !== "closed" ? <Badge variant={one.status === "open" ? "secondary" : "destructive"}>{states[one.status]}</Badge> : null}{one.difference ? <span className="block text-sm tabular-nums">{money(one.difference)}</span> : null}</span></button></li>
          ))}
          {past.data && !past.data.some((one) => one.id !== mine?.id) ? <li className="p-6 text-muted-foreground">No earlier shift.</li> : null}
        </ul></section>
      {doing === "cash" && mine ? <CashDialog shift={mine} options={options} onDone={refresh} onClose={() => setDoing(null)} /> : null}
      {doing === "close" && mine ? <CloseDialog shift={mine} canApprove={options.can_approve} onDone={(shift) => { refresh(); setChosen(shift.id); }} onClose={() => setDoing(null)} /> : null}
      {chosen ? <ShiftDialog id={chosen} options={options} print={print} onDone={refresh} onClose={() => setChosen(null)} /> : null}
    </div>
  );
}

function CashDialog({ shift, options, onDone, onClose }: { shift: Shift; options: Options; onDone: () => void; onClose: () => void }) {
  const [type, setType] = useState<"in" | "out" | "drop">("out"), [amount, setAmount] = useState(""), [reason, setReason] = useState(""), [account, setAccount] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [request] = useState(newId);
  const accounts = options.accounts.filter((one) => (type === "out") === (one.type === "expense"));
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await pos.moveCash(shift.id, { request_id: request, type, amount: Number(amount), reason, account_id: account ? Number(account) : null }); toast.success("Written down."); onDone(); } catch (failure) { setError(getErrorMessage(failure, "This could not be saved.")); setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent><DialogHeader><DialogTitle>Cash in or out</DialogTitle><DialogDescription>For money that is not a sale.</DialogDescription></DialogHeader>
      <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="What happens">{([["out", "Pay out"], ["drop", "To the bank"], ["in", "Put in"]] as const).map(([value, name]) => <Button key={value} type="button" className="h-11" variant={type === value ? "default" : "outline"} aria-pressed={type === value} onClick={() => { setType(value); setAccount(""); }}>{name}</Button>)}</div>
        <Money label="Amount (ETB)" type="number" min={0.01} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
        <Field label={type === "out" ? "Paid for" : "Reason"} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        <div className="grid gap-1.5"><Label htmlFor="pos-account">{type === "out" ? "Kind of expense" : "Bank account or safe"}</Label><NativeSelect id="pos-account" className="h-11 w-full" value={account} onChange={(event) => setAccount(event.target.value)}><NativeSelectOption value="">{type === "out" ? "General expenses" : "Main bank account"}</NativeSelectOption>{accounts.map((one) => <NativeSelectOption key={one.id} value={one.id}>{one.name}</NativeSelectOption>)}</NativeSelect></div>
        <Problem>{error}</Problem><Button className="h-12" disabled={busy}>Save</Button>
      </form></DialogContent></Dialog>
  );
}

function CloseDialog({ shift, canApprove, onDone, onClose }: { shift: Shift; canApprove: boolean; onDone: (shift: Shift) => void; onClose: () => void }) {
  const waiting = useUnsent().length;
  const [pieces, setPieces] = useState<Record<number, string>>({}), [coins, setCoins] = useState(""), [reason, setReason] = useState(""), [differs, setDiffers] = useState(false), [approval, setApproval] = useState(noApproval), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const counted = cents(notes.reduce((sum, note) => sum + note * Number(pieces[note] || 0), 0) + Number(coins || 0));
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { onDone(await pos.closeShift(shift.id, { counted_cash: counted, denominations: Object.fromEntries(Object.entries(pieces).filter(([, value]) => Number(value) > 0).map(([note, value]) => [note, Number(value)])), reason: reason || null, ...approvalBody(approval) })); } catch (failure) { const text = getErrorMessage(failure, "The shift could not be closed."); if (text.startsWith("The cash does not match")) setDiffers(true); setError(text); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-h-[94dvh] overflow-y-auto"><DialogHeader><DialogTitle>Count the cash</DialogTitle><DialogDescription>Write how many of each note are in the drawer, with the money it started with.</DialogDescription></DialogHeader>
      {waiting ? <Problem>{waiting} sale(s) on this device are not sent yet. Wait for the connection before you close.</Problem> : null}
      <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-3 gap-3">{notes.map((note) => <div key={note} className="grid gap-1.5"><Label htmlFor={`note-${note}`}>{note} birr</Label><Input id={`note-${note}`} className="h-11" type="number" inputMode="numeric" min={0} step={1} placeholder="0" value={pieces[note] ?? ""} onChange={(event) => setPieces({ ...pieces, [note]: event.target.value })} /></div>)}</div>
        <Money label="Coins and other cash (ETB)" type="number" min={0} step="0.01" value={coins} onChange={(event) => setCoins(event.target.value)} />
        <p className="flex justify-between border-t pt-3 text-xl font-semibold tabular-nums"><span>Counted</span>{money(counted)}</p>
        {differs ? <><Field label="Why does the cash not match?" required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />{!canApprove ? <ApprovalFields why="A manager can accept the difference now. Without one, the shift closes and waits for a manager." value={approval} onChange={setApproval} /> : null}</> : null}
        <Problem>{error}</Problem><Button className="h-12" disabled={busy || waiting > 0}>{busy ? "Closing…" : "Close the shift"}</Button>
      </form></DialogContent></Dialog>
  );
}

function ShiftDialog({ id, options, print, onDone, onClose }: { id: number; options: Options; print: (id: number, paper: "80mm" | "a4") => void; onDone: () => void; onClose: () => void }) {
  const shift = useQuery({ queryKey: ["pos", getWorkspaceScopeKey(), "shift", id], queryFn: () => pos.shift(id) }), one = shift.data;
  const [error, setError] = useState("");
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{one ? `${one.register.name}, shift ${one.z_number}` : "Shift"}</DialogTitle><DialogDescription>{one ? `${one.cashier_name}, ${when(one.opened_at)}${one.closed_at ? ` to ${when(one.closed_at)}` : ""}. ${states[one.status]}.` : "Loading…"}</DialogDescription></DialogHeader>
      {one ? <ReportView report={one.summary} /> : null}
      <Problem>{error || (shift.isError ? getErrorMessage(shift.error) : "")}</Problem>
      {one ? <div className="flex flex-wrap gap-2"><Button variant="outline" className="h-11" onClick={() => print(id, "80mm")}>Print {one.status === "open" ? "X" : "Z"} report</Button><Button variant="outline" className="h-11" onClick={() => print(id, "a4")}>On A4</Button>
        {one.status === "pending_approval" && options.can_approve && one.cashier_id !== options.cashier.id ? <Button className="h-11" onClick={() => void pos.approveShift(id).then(() => { onDone(); void shift.refetch(); }).catch((failure) => setError(getErrorMessage(failure)))}>Accept the difference</Button> : null}</div> : null}
    </DialogContent></Dialog>
  );
}

function Conflicts({ rows, canApprove, onSettled }: { rows: Conflict[]; canApprove: boolean; onSettled: () => void }) {
  const [why, setWhy] = useState<Record<number, string>>({}), [error, setError] = useState<Record<number, string>>({});
  const settle = (id: number, action: "accept" | "cancel") => void pos.settle(id, { action, reason: why[id] }).then(onSettled).catch((failure) => setError({ ...error, [id]: getErrorMessage(failure, "This could not be settled.") }));
  return (
    <section className="space-y-3 rounded-xl border border-destructive p-4 sm:p-6"><h2 className="text-lg font-semibold">Offline sales that need a decision</h2><p className="text-sm">The customer has the goods and paid. The shift cannot be closed before these are settled.</p>
      <ul className="divide-y">{rows.map((one) => (
        <li key={one.id} className="space-y-2 py-4"><p className="flex justify-between gap-4 font-medium"><span>{when(one.sale.sold_at)}, {one.register?.name}, {one.sale.lines.length} item(s)</span><span className="tabular-nums">{money(one.charged)}</span></p><p className="text-sm">{one.reason}</p>
          {canApprove ? <div className="flex flex-wrap items-end gap-2"><Button className="h-11" onClick={() => settle(one.id, "accept")}>Book at the price paid</Button><Field className="min-w-52 flex-1" label="If the goods came back and the money was returned: why" value={why[one.id] ?? ""} maxLength={500} onChange={(event) => setWhy({ ...why, [one.id]: event.target.value })} /><Button variant="outline" className="h-11" disabled={!why[one.id]?.trim()} onClick={() => settle(one.id, "cancel")}>Cancel the sale</Button></div> : <p className="text-sm text-muted-foreground">A manager settles this.</p>}
          <Problem>{error[one.id]}</Problem></li>
      ))}</ul></section>
  );
}
