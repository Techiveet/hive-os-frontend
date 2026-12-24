"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { financeApi } from "@/modules/finance/api";
import type { FinanceAccount, FinanceContact, FinanceDocument } from "@/modules/finance/types";
import { BusyLabel, FinanceError, Money } from "@/modules/finance/pages/components/finance-shell";

type Payload = Record<string, unknown>;

export const today = () => new Date().toLocaleDateString("en-CA");
const text = (values: FormData, name: string) => (values.get(name) as string) || null;
const amount = (values: FormData, name: string) => (values.get(name) ? Number(values.get(name)) : null);
const round = (value: number) => Math.round(value * 100) / 100;
export const leftOf = (document: FinanceDocument) => round(Number(document.total) - Number(document.paid_amount));

function FormDialog({ open, title, description, busy, submit, disabled, onOpenChange, onSubmit, wide, children }: { open: boolean; title: string; description: ReactNode; busy: boolean; submit: string; disabled?: boolean; onOpenChange: (open: boolean) => void; onSubmit: (values: FormData) => void; wide?: boolean; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={wide ? "max-h-[90vh] overflow-y-auto sm:max-w-3xl" : "max-h-[90vh] overflow-y-auto"}>
        <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); }} className="flex min-w-0 flex-col gap-5">
          <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
          <FieldGroup>{children}</FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || disabled}><BusyLabel busy={busy}>{submit}</BusyLabel></Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Where the money went, when, how, and the number on the cheque or transfer. */
function PaymentFields({ accounts, method: first = "bank_transfer", foreign }: { accounts: FinanceAccount[]; method?: string | null; foreign?: string }) {
  const [method, setMethod] = useState(first ?? "bank_transfer");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="payment-bank">Cash or bank account (required)</FieldLabel>
          <NativeSelect id="payment-bank" name="bank_account_id" required defaultValue={accounts.length === 1 ? String(accounts[0].id) : ""}>
            <NativeSelectOption value="" disabled>Select an account</NativeSelectOption>
            {accounts.map((a) => <NativeSelectOption key={a.id} value={String(a.id)}>{a.code} · {a.name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field><FieldLabel htmlFor="payment-date">Payment date (required)</FieldLabel><Input id="payment-date" name="date" type="date" required max={today()} defaultValue={today()} /></Field>
        <Field>
          <FieldLabel htmlFor="payment-method">Payment method (required)</FieldLabel>
          <NativeSelect id="payment-method" name="payment_method" required value={method} onChange={(event) => setMethod(event.target.value)}>
            <NativeSelectOption value="bank_transfer">Bank transfer</NativeSelectOption>
            <NativeSelectOption value="account_payee_cheque">Account-payee cheque</NativeSelectOption>
            <NativeSelectOption value="nbe_authorized">Telebirr, card or other electronic</NativeSelectOption>
            <NativeSelectOption value="cash">Cash</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field><FieldLabel htmlFor="payment-reference">{method === "account_payee_cheque" ? "Cheque number (required)" : "Reference number"}</FieldLabel><Input id="payment-reference" name="payment_reference" maxLength={120} required={method === "account_payee_cheque"} /></Field>
      </div>
      {foreign ? <Field><FieldLabel htmlFor="payment-rate">{foreign} exchange rate on this date</FieldLabel><Input id="payment-rate" name="exchange_rate" type="number" min="0" step="any" inputMode="decimal" /><FieldDescription>Leave empty to use the rate saved for this date.</FieldDescription></Field> : null}
    </>
  );
}

const paymentPayload = (values: FormData): Payload => ({
  bank_account_id: Number(values.get("bank_account_id")), date: text(values, "date"), payment_method: text(values, "payment_method"),
  payment_reference: text(values, "payment_reference"), exchange_rate: amount(values, "exchange_rate"), withholding_certificate: text(values, "withholding_certificate"),
});

export function PaymentDialog({ document, accounts, busy, baseCurrency, onOpenChange, onSubmit }: { document: FinanceDocument | null; accounts: FinanceAccount[]; busy: boolean; baseCurrency: string; onOpenChange: (open: boolean) => void; onSubmit: (payload: Payload) => void }) {
  if (!document) return null;
  const remaining = leftOf(document);
  const isSale = document.type === "sales_invoice";
  const withhold = round(Number(document.withholding_amount ?? 0) - Number(document.withholding_settled ?? 0));
  const vat = round(Number(document.vat_withholding_amount ?? 0) - Number(document.vat_withholding_settled ?? 0));
  return (
    <FormDialog open title={isSale ? "Record money received" : "Record payment"} busy={busy} submit="Record payment" disabled={accounts.length === 0} onOpenChange={onOpenChange}
      description={<>{document.number} has <Money value={remaining} currency={document.currency} /> left. Cash above the legal limit for one person in a day is stopped.</>}
      onSubmit={(values) => onSubmit({ ...paymentPayload(values), amount: Number(values.get("amount")), withholding_amount: amount(values, "withholding_amount"), vat_withheld_amount: amount(values, "vat_withheld_amount") })}>
      <Field><FieldLabel htmlFor="payment-amount">Amount taken off the {isSale ? "invoice" : "bill"} (required)</FieldLabel><Input id="payment-amount" name="amount" type="number" min="0.01" max={remaining} step="0.01" defaultValue={remaining} required autoFocus /><FieldDescription>{isSale ? "The money received plus any tax the customer kept." : "The money paid plus the tax you keep for the tax office."}</FieldDescription></Field>
      <PaymentFields accounts={accounts} method={document.payment_method} foreign={document.currency !== baseCurrency ? document.currency : undefined} />
      {isSale || withhold > 0 || vat > 0 ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {isSale || withhold > 0 ? <Field><FieldLabel htmlFor="payment-withholding">Income tax {isSale ? "customer kept" : "withheld"}</FieldLabel><Input id="payment-withholding" name="withholding_amount" type="number" min="0" step="0.01" placeholder={isSale ? "0.00" : String(withhold)} /></Field> : null}
          {isSale || vat > 0 ? <Field><FieldLabel htmlFor="payment-vat">VAT {isSale ? "customer kept" : "withheld"}</FieldLabel><Input id="payment-vat" name="vat_withheld_amount" type="number" min="0" step="0.01" placeholder={isSale ? "0.00" : String(vat)} /></Field> : null}
          <Field><FieldLabel htmlFor="payment-certificate">Certificate number</FieldLabel><Input id="payment-certificate" name="withholding_certificate" maxLength={120} /></Field>
        </div>
      ) : null}
    </FormDialog>
  );
}

type Row = { amount: string; withheld: string };

/** Several invoices of one customer, or bills of one supplier, settled with one payment. */
export function SettleDialog({ open, group, contacts, accounts, busy, baseCurrency, onOpenChange, onSubmit }: { open: boolean; group: "sales" | "purchases"; contacts: FinanceContact[]; accounts: FinanceAccount[]; busy: boolean; baseCurrency: string; onOpenChange: (open: boolean) => void; onSubmit: (payload: Payload) => void }) {
  const [contactId, setContactId] = useState("");
  const [currency, setCurrency] = useState("");
  const [rows, setRows] = useState<Record<number, Row>>({});
  const type = group === "sales" ? "sales_invoice" : "purchase_bill";
  const query = useQuery({ queryKey: ["finance", "documents", "open", type, contactId], enabled: open && contactId !== "", queryFn: () => financeApi.documents({ type, contact_id: Number(contactId), per_page: 200 }) });
  const all = (query.data?.data ?? []).filter((document) => ["posted", "partially_paid"].includes(document.status) && leftOf(document) > 0);
  const currencies = [...new Set(all.map((document) => document.currency))];
  const chosen = currencies.includes(currency) ? currency : (currencies[0] ?? baseCurrency);
  const documents = all.filter((document) => document.currency === chosen).sort((a, b) => (a.due_date ?? a.document_date).localeCompare(b.due_date ?? b.document_date));
  const picked = documents.filter((document) => Number(rows[document.id]?.amount) > 0);
  const total = round(picked.reduce((sum, document) => sum + Number(rows[document.id].amount), 0));
  const change = (id: number, patch: Partial<Row>) => setRows((current) => ({ ...current, [id]: { ...{ amount: "", withheld: "" }, ...current[id], ...patch } }));
  return (
    <FormDialog open={open} wide title={group === "sales" ? "Receive money" : "Pay bills"} busy={busy} submit={picked.length ? "Record payment" : "Choose what to settle"} disabled={picked.length === 0}
      description={group === "sales" ? "One receipt can settle several invoices of a customer." : "One payment can settle several bills of a supplier. Tax to withhold is worked out for you."}
      onOpenChange={onOpenChange}
      onSubmit={(values) => onSubmit({ ...paymentPayload(values), allocations: picked.map((document) => ({ document_id: document.id, amount: Number(rows[document.id].amount), ...(rows[document.id].withheld ? { withholding_amount: Number(rows[document.id].withheld) } : {}) })) })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="settle-contact">{group === "sales" ? "Customer" : "Supplier"} (required)</FieldLabel>
          <NativeSelect id="settle-contact" value={contactId} required onChange={(event) => { setContactId(event.target.value); setRows({}); }}>
            <NativeSelectOption value="" disabled>Select a name</NativeSelectOption>
            {contacts.map((contact) => <NativeSelectOption key={contact.id} value={String(contact.id)}>{contact.code} · {contact.name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        {currencies.length > 1 ? <Field><FieldLabel htmlFor="settle-currency">Currency</FieldLabel><NativeSelect id="settle-currency" value={chosen} onChange={(event) => { setCurrency(event.target.value); setRows({}); }}>{currencies.map((code) => <NativeSelectOption key={code} value={code}>{code}</NativeSelectOption>)}</NativeSelect></Field> : null}
      </div>
      {query.isError ? <FinanceError error={query.error} /> : contactId === "" ? null : query.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : documents.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is waiting to be paid.</p> : (
        <div className="flex flex-col divide-y rounded-md border">
          {documents.map((document) => (
            <div key={document.id} className="grid grid-cols-2 items-end gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
              <label className="col-span-2 flex items-start gap-3 sm:col-span-1">
                <input type="checkbox" className="mt-1 size-4" checked={Number(rows[document.id]?.amount) > 0} onChange={(event) => change(document.id, { amount: event.target.checked ? String(leftOf(document)) : "" })} />
                <span className="flex min-w-0 flex-col"><span className="font-mono text-sm font-medium">{document.number}</span><span className="text-xs text-muted-foreground">{document.due_date ? `Due ${document.due_date.slice(0, 10)}` : document.document_date.slice(0, 10)}, <Money value={leftOf(document)} currency={document.currency} /> left</span></span>
              </label>
              <Field><FieldLabel htmlFor={`settle-${document.id}`} className="text-xs">Settle now</FieldLabel><Input id={`settle-${document.id}`} type="number" min="0" max={leftOf(document)} step="0.01" value={rows[document.id]?.amount ?? ""} onChange={(event) => change(document.id, { amount: event.target.value })} /></Field>
              <Field><FieldLabel htmlFor={`settle-tax-${document.id}`} className="text-xs">{group === "sales" ? "Tax they kept" : "Tax withheld"}</FieldLabel><Input id={`settle-tax-${document.id}`} type="number" min="0" step="0.01" placeholder={group === "purchases" ? "Automatic" : "0.00"} value={rows[document.id]?.withheld ?? ""} onChange={(event) => change(document.id, { withheld: event.target.value })} /></Field>
            </div>
          ))}
          <div className="flex items-center justify-between p-3 text-sm font-medium"><span>Total settled</span><Money value={total} currency={chosen} /></div>
        </div>
      )}
      {documents.length > 0 ? <><PaymentFields accounts={accounts} foreign={chosen !== baseCurrency ? chosen : undefined} /><Field><FieldLabel htmlFor="settle-certificate">Withholding certificate number</FieldLabel><Input id="settle-certificate" name="withholding_certificate" maxLength={120} /></Field></> : null}
    </FormDialog>
  );
}

/** Money on account or a credit note used against open invoices. */
export function ApplyDialog({ document, busy, onOpenChange, onSubmit }: { document: FinanceDocument | null; busy: boolean; onOpenChange: (open: boolean) => void; onSubmit: (allocations: Array<{ document_id: number; amount: number }>) => void }) {
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const target = document && ["customer_receipt", "credit_note"].includes(document.type) ? "sales_invoice" : "purchase_bill";
  const query = useQuery({ queryKey: ["finance", "documents", "open", target, String(document?.contact_id)], enabled: Boolean(document?.contact_id), queryFn: () => financeApi.documents({ type: target, contact_id: document!.contact_id!, per_page: 200 }) });
  if (!document) return null;
  const left = leftOf(document);
  const open = (query.data?.data ?? []).filter((row) => ["posted", "partially_paid"].includes(row.status) && row.currency === document.currency && leftOf(row) > 0);
  const used = round(open.reduce((sum, row) => sum + Number(amounts[row.id] || 0), 0));
  return (
    <FormDialog open title={`Use ${document.number}`} busy={busy} submit="Use it" disabled={used <= 0 || used > left} onOpenChange={onOpenChange}
      description={<><Money value={round(left - used)} currency={document.currency} /> of this document is left to use.</>}
      onSubmit={() => onSubmit(open.filter((row) => Number(amounts[row.id]) > 0).map((row) => ({ document_id: row.id, amount: Number(amounts[row.id]) })))}>
      {!document.contact_id ? <p className="text-sm text-muted-foreground">Give this document a contact first.</p> : query.isError ? <FinanceError error={query.error} /> : query.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : open.length === 0 ? <p className="text-sm text-muted-foreground">This contact has no open documents in {document.currency}.</p> : open.map((row) => (
        <Field key={row.id}><FieldLabel htmlFor={`apply-${row.id}`}><span className="font-mono">{row.number}</span>, <Money value={leftOf(row)} currency={row.currency} /> left</FieldLabel><div className="flex gap-2"><Input id={`apply-${row.id}`} type="number" min="0" max={leftOf(row)} step="0.01" value={amounts[row.id] ?? ""} onChange={(event) => setAmounts((current) => ({ ...current, [row.id]: event.target.value }))} /><Button type="button" variant="outline" onClick={() => setAmounts((current) => ({ ...current, [row.id]: String(round(Math.min(leftOf(row), left - used + Number(current[row.id] || 0)))) }))}>Fill</Button></div></Field>
      ))}
    </FormDialog>
  );
}

export function EinvoiceDialog({ document, busy, onOpenChange, onSubmit }: { document: FinanceDocument | null; busy: boolean; onOpenChange: (open: boolean) => void; onSubmit: (payload: Payload) => void }) {
  if (!document) return null;
  return (
    <FormDialog open title="E-invoice registration" busy={busy} submit="Save numbers" onOpenChange={onOpenChange} description={`Enter what the Ministry of Revenues returned for ${document.number}. It is printed on the invoice.`}
      onSubmit={(values) => onSubmit({ einvoice_reference: text(values, "irn"), einvoice_receipt_number: text(values, "rrn"), einvoice_qr: text(values, "qr") })}>
      <Field><FieldLabel htmlFor="einvoice-irn">Invoice registration number, IRN (required)</FieldLabel><Input id="einvoice-irn" name="irn" required maxLength={255} defaultValue={document.einvoice_reference ?? ""} /></Field>
      <Field><FieldLabel htmlFor="einvoice-rrn">Receipt registration number, RRN</FieldLabel><Input id="einvoice-rrn" name="rrn" maxLength={120} defaultValue={document.einvoice_receipt_number ?? ""} /></Field>
      <Field><FieldLabel htmlFor="einvoice-qr">QR text</FieldLabel><Input id="einvoice-qr" name="qr" maxLength={4000} /></Field>
    </FormDialog>
  );
}
