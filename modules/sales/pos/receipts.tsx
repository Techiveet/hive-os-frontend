"use client";

import { useState, type FormEvent } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { cents, money, newId, paymentNames, plain, pos, printPdf, when, type PaymentMethod, type ReceiptDetail, type Shift } from "./api";
import { ApprovalFields, approvalBody, Field, Money, noApproval, Problem, Rows } from "./parts";

const kinds = { sale: "Sale", return: "Return", void: "Void" };

export function Receipts({ shift, canApprove }: { shift: Shift | null; canApprove: boolean }) {
  const [text, setText] = useState(""), [search, setSearch] = useState(""), [page, setPage] = useState(1), [chosen, setChosen] = useState<number | null>(null);
  const list = useQuery({ queryKey: ["pos", getWorkspaceScopeKey(), "receipts", search, page], queryFn: () => pos.receipts(search, page), placeholderData: keepPreviousData });
  return (
    <section className="space-y-4">
      <form role="search" className="flex max-w-xl gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(text.trim()); setPage(1); }}>
        <Input className="h-12" aria-label="Receipt number" placeholder="Receipt number or fiscal number" value={text} onChange={(event) => setText(event.target.value)} /><Button className="h-12">Find</Button>
      </form>
      {list.isError ? <Problem>{getErrorMessage(list.error, "The receipts could not be loaded.")}</Problem> : null}
      {list.isPending ? <p role="status">Loading the receipts…</p> : null}
      {list.data ? (
        <ul className="divide-y rounded-xl border bg-card">
          {list.data.data.map((one) => (
            <li key={one.id}><button type="button" onClick={() => setChosen(one.id)} className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
              <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 font-medium">{one.receipt_number}{one.kind !== "sale" ? <Badge variant="secondary">{kinds[one.kind]}</Badge> : null}{one.was_offline ? <Badge variant="outline">Sold offline</Badge> : null}</span><span className="text-sm text-muted-foreground">{when(one.sold_at)}, {one.register?.name ?? "Old register"}{one.shift?.cashier_name ? `, ${one.shift.cashier_name}` : ""}</span></span>
              <span className="font-semibold tabular-nums">{money(one.total)}</span></button></li>
          ))}
          {!list.data.data.length ? <li className="p-6 text-muted-foreground">No receipt found.</li> : null}
        </ul>
      ) : null}
      {list.data && (page > 1 || list.data.next_page_url) ? <div className="flex gap-2"><Button variant="outline" className="h-11" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</Button><Button variant="outline" className="h-11" disabled={!list.data.next_page_url} onClick={() => setPage(page + 1)}>Older</Button></div> : null}
      {chosen ? <ReceiptDialog key={chosen} id={chosen} shift={shift} canApprove={canApprove} onOpen={setChosen} onClose={() => setChosen(null)} /> : null}
    </section>
  );
}

function ReceiptDialog({ id, shift, canApprove, onOpen, onClose }: { id: number; shift: Shift | null; canApprove: boolean; onOpen: (id: number) => void; onClose: () => void }) {
  const client = useQueryClient(), { hasAnyPermission } = usePermissions();
  const [doing, setDoing] = useState<"return" | "void" | "paper" | null>(null), [number, setNumber] = useState<string | null>(null), [error, setError] = useState("");
  const receipt = useQuery({ queryKey: ["pos", getWorkspaceScopeKey(), "receipt", id], queryFn: () => pos.receipt(id) });
  const one = receipt.data, sale = one?.snapshot;
  const left = one?.returnable.some((line) => line.left > 0) ?? false;
  const print = (paper: "80mm" | "a4") => void printPdf(`receipts/${id}/pdf`, paper).catch((failure) => setError(getErrorMessage(failure, "The receipt could not be printed.")));
  if (doing === "paper" && one) return <PrintDocumentDialog kind="pos_receipts" path={`/sales/register/receipts/${id}/pdf`} params={{ paper: "a4" }} filename={`${one.receipt_number}.pdf`} canSeal={hasAnyPermission(["approve_pos", "manage_pos", "manage_sales"])} onClose={() => setDoing(null)} />;
  const finished = () => { setDoing(null); void client.invalidateQueries({ queryKey: ["pos"] }); };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{one ? `${kinds[one.kind]} ${one.receipt_number}` : "Receipt"}</DialogTitle><DialogDescription>{one ? `${when(one.sold_at)}${one.shift?.cashier_name ? `, ${one.shift.cashier_name}` : ""}` : "Loading…"}</DialogDescription></DialogHeader>
        {receipt.isError ? <Problem>{getErrorMessage(receipt.error, "The receipt could not be opened.")}</Problem> : null}
        {one && sale ? doing === "return" || doing === "void" ? <TakeBack receipt={one} kind={doing} canApprove={canApprove} onDone={finished} onCancel={() => setDoing(null)} /> : (
          <>
            <ul className="divide-y border-y text-sm">{sale.lines.map((line, index) => <li key={index} className="grid grid-cols-[1fr_auto] gap-4 py-2"><span>{line.description}<span className="block text-muted-foreground tabular-nums">{plain(line.quantity)} {line.unit} × {money(line.unit_price)}{line.discount_percent ? `, less ${plain(line.discount_percent)}%` : ""}{line.damaged ? ", damaged" : ""}</span></span><span className="tabular-nums">{money(line.quantity * line.unit_price * (1 - line.discount_percent / 100))}</span></li>)}</ul>
            <Rows rows={[["VAT", money(sale.tax_total)], ["Total", money(sale.total), true], ...one.payments.map((row): [string, string] => [`${paymentNames[row.method] ?? row.method}${row.reference ? `, ${row.reference}` : ""}`, money(row.amount)])]} />
            {one.reason ? <p className="text-sm">Reason: {one.reason}</p> : null}
            {one.original ? <Button variant="link" className="h-11 justify-start px-0" onClick={() => onOpen(one.original!.id)}>For sale {one.original.receipt_number}</Button> : null}
            {one.returns.map((back) => <Button key={back.id} variant="link" className="h-11 justify-start px-0" onClick={() => onOpen(back.id)}>{back.receipt_number}, {money(back.total)}</Button>)}
            <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); setError(""); pos.fiscalNumber(id, (number ?? "").trim()).then(() => { toast.success("Number saved."); void receipt.refetch(); }).catch((failure) => setError(getErrorMessage(failure, "The number could not be saved."))); }}>
              <Field className="flex-1" label="Number on the fiscal machine’s receipt" required maxLength={80} value={number ?? one.fiscal_number ?? ""} onChange={(event) => setNumber(event.target.value)} /><Button variant="outline" className="h-11" disabled={number === null}>Save</Button>
            </form>
            <Problem>{error}</Problem>
            <div className="grid gap-2 sm:grid-cols-3"><Button variant="outline" className="h-11" onClick={() => print("80mm")}>Small receipt</Button><Button variant="outline" className="h-11" onClick={() => print("a4")}>Print on A4</Button><Button variant="outline" className="h-11" onClick={() => setDoing("paper")}>PDF</Button></div>
            {one.kind === "sale" && left ? shift ? <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="h-11" onClick={() => setDoing("return")}>Take goods back</Button>{one.shift?.id === shift.id && !one.returns.length ? <Button variant="outline" className="h-11 text-destructive" onClick={() => setDoing("void")}>Void the sale</Button> : null}</div> : <p className="text-sm text-muted-foreground">Open your shift to take goods back.</p> : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TakeBack({ receipt, kind, canApprove, onDone, onCancel }: { receipt: ReceiptDetail; kind: "return" | "void"; canApprove: boolean; onDone: () => void; onCancel: () => void }) {
  const lines = receipt.snapshot.lines.map((line, index) => ({ ...line, order_line_id: receipt.returnable[index].order_line_id, left: receipt.returnable[index].left }));
  const [quantities, setQuantities] = useState<Record<number, string>>({}), [damaged, setDamaged] = useState<Record<number, boolean>>({});
  const [reason, setReason] = useState(""), [approval, setApproval] = useState(noApproval), [error, setError] = useState(""), [busy, setBusy] = useState(false), [request, setRequest] = useState(newId);
  const credit = receipt.payments.some((row) => row.method === "credit");
  const [method, setMethod] = useState<PaymentMethod>(credit ? "credit" : "cash"), [offDebt, setOffDebt] = useState(""), [reference, setReference] = useState("");
  const wanted = lines.map((line) => ({ order_line_id: line.order_line_id, quantity: Number(quantities[line.order_line_id] || 0), damaged: damaged[line.order_line_id] ?? false })).filter((line) => line.quantity > 0);
  const value = cents(wanted.reduce((sum, row) => { const line = lines.find((one) => one.order_line_id === row.order_line_id)!; return sum + cents(row.quantity * line.unit_price * (1 - line.discount_percent / 100) * (1 + line.tax_percent / 100)); }, 0));

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const split = credit && method !== "credit" && Number(offDebt) > 0;
    const refunds = split ? [{ method: "credit", amount: cents(Number(offDebt)) }, { method, amount: cents(value - Number(offDebt)), reference: reference || null }] : [{ method, reference: reference || null }];
    try {
      const sale = kind === "void" ? await pos.voidSale(receipt.id, { request_id: request, reason, ...approvalBody(approval) }) : await pos.takeBack(receipt.id, { request_id: request, reason, lines: wanted, refunds, ...approvalBody(approval) });
      toast.success(`${sale.receipt_number}: give back ETB ${money(Math.abs((sale.payments ?? []).filter((row) => row.method !== "credit").reduce((sum, row) => sum + row.amount, 0)))}.`);
      onDone();
    } catch (failure) { if (isAxiosError(failure) && failure.response) setRequest(newId()); setError(getErrorMessage(failure, "This could not be finished.")); } finally { setBusy(false); }
  }
  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
      {kind === "void" ? <p>The whole sale is undone: the goods go back to the store and the money goes back the way it came.</p> : (
        <>
          <ul className="divide-y border-y">{lines.filter((line) => line.left > 0).map((line) => (
            <li key={line.order_line_id} className="grid grid-cols-[1fr_6rem] items-center gap-3 py-3"><span><span className="block font-medium">{line.description}</span><span className="text-sm text-muted-foreground">up to {plain(line.left)} {line.unit}</span>
              {quantities[line.order_line_id] ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5" checked={damaged[line.order_line_id] ?? false} onChange={(event) => setDamaged({ ...damaged, [line.order_line_id]: event.target.checked })} />Damaged, cannot be sold again</label> : null}</span>
              <Input aria-label={`Quantity of ${line.description} coming back`} className="h-11 text-right" type="number" inputMode="decimal" min={0} max={line.left} step={Number.isInteger(line.quantity) ? 1 : "any"} value={quantities[line.order_line_id] ?? ""} placeholder="0" onChange={(event) => setQuantities({ ...quantities, [line.order_line_id]: event.target.value })} /></li>
          ))}</ul>
          <p className="flex justify-between text-lg font-semibold tabular-nums"><span>To give back</span>{money(value)}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="How the money goes back">{(["cash", "telebirr", "bank", "card", "exchange", ...(credit ? ["credit"] : [])] as PaymentMethod[]).map((one) => <Button key={one} type="button" className="h-11" variant={method === one ? "default" : "outline"} aria-pressed={method === one} onClick={() => setMethod(one)}>{one === "exchange" ? "Exchange for other goods" : one === "credit" ? "Off the debt" : paymentNames[one]}</Button>)}</div>
          {method === "exchange" ? <p className="text-sm text-muted-foreground">The customer pays the next sale with the number of this return.</p> : null}
          {credit && method !== "credit" ? <Money label="First off the debt" hint="What the customer still owes of this sale is taken off before money goes back." value={offDebt} onChange={(event) => setOffDebt(event.target.value)} /> : null}
          {!["cash", "credit", "exchange"].includes(method) ? <Field label="Reference of the money sent back" required maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} /> : null}
        </>
      )}
      <Field label="Reason" required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      {!canApprove ? <ApprovalFields why={kind === "void" ? "A manager has to approve a void." : "A manager has to approve a return."} value={approval} onChange={setApproval} /> : null}
      <Problem>{error}</Problem>
      <div className="flex gap-2"><Button type="button" variant="outline" className="h-12" onClick={onCancel}>Cancel</Button><Button className="h-12 flex-1" variant={kind === "void" ? "destructive" : "default"} disabled={busy || (kind === "return" && !wanted.length)}>{busy ? "Working…" : kind === "void" ? "Void the sale" : "Take back"}</Button></div>
    </form>
  );
}
