"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { cents, money, newId, paymentNames, pos, type CartBody, type OfflineSale, type Payment, type PaymentMethod, type Sale } from "./api";
import { noConnection, unsent } from "./offline";
import { ApprovalFields, approvalBody, Field, Money, noApproval, Problem } from "./parts";

export type Done = { sale: Sale } | { waiting: OfflineSale; change: number };
type Row = { id: number; method: PaymentMethod; amount: string; tendered: string; reference: string };

export function PayDialog({ cart, online, later, local, limit, walkIn, held, onDone, onClose }: {
  cart: CartBody; online: boolean; later: Omit<OfflineSale, "request_id" | "sold_at" | "payments">; local: { total: number; given: number }; limit: number; walkIn: boolean; held?: number;
  onDone: (done: Done) => void; onClose: () => void;
}) {
  const [request, setRequest] = useState(newId);
  const [rows, setRows] = useState<Row[]>([{ id: 1, method: "cash", amount: "", tendered: "", reference: "" }]);
  const [approval, setApproval] = useState(noApproval);
  const [why, setWhy] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const quote = useQuery({ queryKey: ["pos", getWorkspaceScopeKey(), "quote", cart], queryFn: () => pos.quote(cart), enabled: online, retry: false, gcTime: 0, networkMode: "always" });
  const lost = !online || noConnection(quote.error);
  const total = quote.data?.total ?? (lost ? local.total : null);
  const cashLimit = quote.data?.cash_payment_limit ?? 50000;
  const needs = why || (quote.data?.needs_approval || (lost && local.given > limit + 0.0001) ? `You may give up to ${limit}% discount. A manager has to approve more.` : "");

  const change = (id: number, next: Partial<Row>) => { setError(""); setRows((now) => now.map((row) => (row.id === id ? { ...row, ...next } : row))); };
  // The last row always takes what is left, so one payment needs no typing.
  const amountOf = (row: Row, index: number) => {
    if (row.amount !== "") return cents(Number(row.amount));
    return index === rows.length - 1 ? cents((total ?? 0) - rows.slice(0, -1).reduce((sum, one) => sum + Number(one.amount || 0), 0)) : 0;
  };
  const payments: Payment[] = rows.map((row, index) => ({ method: row.method, amount: amountOf(row, index), tendered: row.method === "cash" && row.tendered ? cents(Number(row.tendered)) : null, reference: row.reference.trim() || null }));
  const paid = cents(payments.reduce((sum, row) => sum + row.amount, 0));
  const back = cents(payments.reduce((sum, row) => sum + Math.max(0, (row.tendered ?? row.amount) - row.amount), 0));
  const blocked = total === null ? "" : paid !== total ? `The payments make ${money(paid)}, the sale is ${money(total)}.`
    : payments.some((row) => !(row.amount > 0)) ? "Each payment needs an amount."
      : payments.some((row) => row.tendered && row.tendered < row.amount) ? "The customer gave less cash than the amount."
        : payments.filter((row) => row.method === "cash").reduce((sum, row) => sum + row.amount, 0) > cashLimit ? `Cash above ETB ${money(cashLimit)} is not allowed for one sale. Use another way to pay.`
          : payments.some((row) => !["cash", "credit"].includes(row.method) && !row.reference) ? "Write the reference of the payment." : "";
  const methods = (Object.keys(paymentNames) as PaymentMethod[]).filter((method) => (method !== "credit" || !walkIn) && (!lost || !["credit", "exchange"].includes(method)));

  function keep() {
    if (needs) { setError("A manager cannot approve without a connection. Lower the discount."); return; }
    if (payments.some((row) => ["credit", "exchange"].includes(row.method))) { setError("Credit needs a connection. Choose another way to pay."); return; }
    const waiting: OfflineSale = { ...later, total: total!, request_id: request, sold_at: new Date().toISOString(), payments };
    try { unsent.add(waiting); } catch { setError("This device has no room to keep the sale. Do not hand over the goods until the connection is back."); return; }
    onDone({ waiting, change: back });
  }

  async function pay() {
    setError(""); setBusy(true);
    try {
      if (lost) { keep(); return; }
      onDone({ sale: await pos.checkout({ ...cart, request_id: request, quote_token: quote.data!.quote_token, payments, held_id: held, ...approvalBody(approval) }) });
    } catch (failure) {
      if (noConnection(failure)) {
        // The server may have booked it already. It is kept with the same number, so it cannot be booked twice.
        if (needs || payments.some((row) => ["credit", "exchange"].includes(row.method))) setError("No answer from the server. Press the button again: the sale is booked only once.");
        else keep();
        return;
      }
      const errors = isAxiosError<{ errors?: Record<string, string[]> }>(failure) ? failure.response?.data?.errors : undefined;
      if (errors?.approval) setWhy(errors.approval[0]);
      else if (errors) { setRequest(newId()); if (errors.quote_token) void quote.refetch(); }
      setError(errors?.approval && !approval.email ? "" : getErrorMessage(failure, "The sale could not be completed."));
    } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Payment</DialogTitle><DialogDescription>{lost ? "No connection: the sale is kept on this device and sent later." : "The receipt is made when you finish."}</DialogDescription></DialogHeader>
        <p className="text-4xl font-semibold tabular-nums" aria-live="polite">{total === null ? "…" : money(total)} <span className="text-base font-normal">ETB</span></p>
        {quote.isError && !lost ? <Problem>{getErrorMessage(quote.error, "The sale could not be priced.")}</Problem> : null}
        {rows.map((row, index) => (
          <fieldset key={row.id} className="grid gap-3 rounded-lg border p-3">
            <legend className="sr-only">Payment {index + 1}</legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Way to pay">
              {methods.map((method) => <Button key={method} type="button" variant={row.method === method ? "default" : "outline"} aria-pressed={row.method === method} className="h-11" onClick={() => change(row.id, { method, tendered: "", reference: "" })}>{paymentNames[method]}</Button>)}
              {rows.length > 1 ? <Button type="button" size="icon" variant="ghost" className="ml-auto size-11" aria-label={`Remove payment ${index + 1}`} onClick={() => setRows((now) => now.filter((one) => one.id !== row.id))}><Trash2 aria-hidden="true" /></Button> : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {rows.length > 1 ? <Money label="Amount" value={row.amount} placeholder={money(amountOf(row, index))} onChange={(event) => change(row.id, { amount: event.target.value })} /> : null}
              {row.method === "cash" ? <Money label="Cash received" value={row.tendered} placeholder={money(amountOf(row, index))} onChange={(event) => change(row.id, { tendered: event.target.value })} /> : null}
              {!["cash", "credit"].includes(row.method) ? <Field label={row.method === "exchange" ? "Return receipt number" : "Reference"} maxLength={120} value={row.reference} onChange={(event) => change(row.id, { reference: event.target.value })} /> : null}
            </div>
            {row.method === "cash" ? <div className="flex flex-wrap gap-2">{[100, 200, 500, 1000, 2000].filter((note) => note >= amountOf(row, index)).slice(0, 3).map((note) => <Button key={note} type="button" variant="secondary" className="h-11 tabular-nums" onClick={() => change(row.id, { tendered: String(note) })}>{note}</Button>)}</div> : null}
          </fieldset>
        ))}
        {rows.length < 4 ? <Button type="button" variant="outline" className="h-11" onClick={() => setRows((now) => [...now.map((row, index) => (index === now.length - 1 && row.amount === "" ? { ...row, amount: "0" } : row)), { id: Math.max(...now.map((row) => row.id)) + 1, method: "telebirr", amount: "", tendered: "", reference: "" }])}>Split the payment</Button> : null}
        {back > 0 ? <p className="flex items-baseline justify-between rounded-lg bg-muted px-3 py-2 text-lg font-semibold tabular-nums"><span>Change</span>{money(back)}</p> : null}
        {needs && !lost ? <ApprovalFields why={needs} value={approval} onChange={setApproval} /> : null}
        <Problem>{error}</Problem>
        {blocked && total !== null ? <p className="text-sm text-muted-foreground">{blocked}</p> : null}
        <Button className="h-14 text-lg" disabled={busy || total === null || Boolean(blocked) || (Boolean(needs) && !lost && !(approval.email && approval.password)) || (quote.isError && !lost)} onClick={() => void pay()}>{busy ? "Finishing…" : "Finish the sale"}</Button>
      </DialogContent>
    </Dialog>
  );
}
