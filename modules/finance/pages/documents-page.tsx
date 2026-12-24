"use client";

import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { useState, type FormEvent } from "react";
import { ArrowRightLeft, Ban, Check, Download, Edit, Hash, Link2, MoreVertical, Plus, Send, Trash2, WalletCards } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { usePermissions } from "@/hooks/use-permissions";
import api from "@/modules/shared/api/http";
import { financeApi } from "@/modules/finance/api";
import { financeOperationsApi } from "@/modules/finance/api/operations";
import type { FinanceAccount, FinanceContact, FinanceDocument } from "@/modules/finance/types";
import { BusyLabel, FinanceError, FinanceShell, FinanceStatus, FinanceTable, FinanceTableSkeleton, Money, useDebouncedValue } from "@/modules/finance/pages/components/finance-shell";
import { ApplyDialog, EinvoiceDialog, PaymentDialog, SettleDialog, leftOf, today } from "@/modules/finance/pages/components/payment-dialogs";
import { notifyMutationOutcome } from "@/modules/workflow/utils/mutation-outcome";

const types = {
  sales: [["sales_quote", "Sales quote"], ["sales_order", "Sales order"], ["sales_invoice", "Sales invoice"], ["customer_receipt", "Customer receipt"], ["credit_note", "Credit note"]],
  purchases: [["purchase_order", "Purchase order"], ["purchase_bill", "Purchase bill"], ["vendor_payment", "Supplier payment"], ["expense", "Expense"], ["debit_note", "Debit note"]],
} as const;

const conversions: Record<string, Array<[string, string]>> = {
  sales_quote: [["sales_order", "Make sales order"], ["sales_invoice", "Make invoice"]],
  sales_order: [["sales_invoice", "Make invoice"]],
  sales_invoice: [["credit_note", "Make credit note"]],
  purchase_order: [["purchase_bill", "Make bill"]],
  purchase_bill: [["debit_note", "Make debit note"]],
};

const receivables = ["customer_receipt", "credit_note", "vendor_payment", "debit_note"];

function showWarnings(document: FinanceDocument) {
  for (const warning of document.warnings ?? []) toast.warning(warning, { duration: 9000 });
}

export default function FinanceDocumentsPage({ group }: { group: "sales" | "purchases" }) {
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim());
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editDoc, setEditDoc] = useState<FinanceDocument | null>(null);
  const [detailDocId, setDetailDocId] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FinanceDocument | null>(null);
  const [paying, setPaying] = useState<FinanceDocument | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [settling, setSettling] = useState(false);
  const [applying, setApplying] = useState<FinanceDocument | null>(null);
  const [registering, setRegistering] = useState<FinanceDocument | null>(null);
  const [voiding, setVoiding] = useState<FinanceDocument | null>(null);

  const client = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const [printing, setPrinting] = useState<FinanceDocument | null>(null);
  const canManage = hasAnyPermission(["manage_finance", group === "sales" ? "manage_sales" : "manage_purchases"]);
  const canApprove = hasAnyPermission(["manage_finance", group === "sales" ? "approve_sales" : "approve_purchases"]);
  const canPay = hasAnyPermission(["manage_finance", "record_finance_payments"]);

  const query = useQuery({ queryKey: ["finance", "documents", group, search, statusFilter, typeFilter], queryFn: () => financeApi.documents({ group, search: search || undefined, status: statusFilter || undefined, type: typeFilter || undefined, per_page: 100 }) });
  const contacts = useQuery({ queryKey: ["finance", "document-contacts", group], queryFn: () => financeApi.contacts({ type: group === "sales" ? "customer" : "vendor", active: true, per_page: 200 }) });
  const year = useQuery({ queryKey: ["finance", "year"], queryFn: financeApi.year });
  const baseCurrency = useQuery({ queryKey: ["finance", "base-currency"], queryFn: financeApi.baseCurrency }).data?.base_currency ?? "ETB";
  const accounts = useQuery({ queryKey: ["finance", "document-accounts"], queryFn: () => financeApi.accounts({ active: true, per_page: 200 }) });
  const detailQuery = useQuery({
    queryKey: ["finance", "documents", "detail", detailDocId],
    enabled: detailOpen && detailDocId !== null,
    queryFn: () => financeApi.getDocument(detailDocId!),
  });

  const create = useMutation({
    mutationFn: financeApi.createDocument,
    onSuccess: async (document) => { await client.invalidateQueries({ queryKey: ["finance"] }); setCreateOpen(false); toast.success(`${document.number} created.`); showWarnings(document); },
    onError: (error) => toast.error(getErrorMessage(error, "The document could not be created.")),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) => financeApi.updateDocument(id, payload),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["finance"] }); setEditDoc(null); setBusyId(null); toast.success("Document updated."); },
    onError: (error) => { toast.error(getErrorMessage(error, "The document could not be updated.")); setBusyId(null); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => financeApi.deleteDocument(id),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["finance"] }); setDeleteTarget(null); setBusyId(null); toast.success("Document deleted."); },
    onError: (error) => { toast.error(getErrorMessage(error, "The document could not be deleted.")); setDeleteTarget(null); setBusyId(null); },
  });

  const extra = useMutation({
    mutationFn: ({ task }: { task: () => Promise<FinanceDocument>; done: (document: FinanceDocument) => string }) => task(),
    onSuccess: async (document, { done }) => {
      await client.invalidateQueries({ queryKey: ["finance"] });
      setSettling(false); setApplying(null); setRegistering(null); setBusyId(null);
      toast.success(done(document));
    },
    onError: (error) => { toast.error(getErrorMessage(error, "This could not be saved.")); setBusyId(null); },
  });

  const action = useMutation({
    mutationFn: ({ document, action, payload = {} }: { document: FinanceDocument; action: "approve" | "post" | "pay" | "void"; payload?: Record<string, unknown> }) => financeApi.documentAction(document.id, action, payload),
    onMutate: ({ document }) => setBusyId(document.id),
    onSuccess: async (data, variables) => {
      await client.invalidateQueries({ queryKey: ["finance"] });
      setPaying(null);
      setVoiding(null);
      setBusyId(null);
      const done = { approve: "approved", post: "posted", pay: "payment recorded", void: "voided" }[variables.action];
      notifyMutationOutcome(data, { savedMessage: `Document ${done}.`, queryClient: client });
      if (variables.action === "approve") showWarnings(data);
    },
    onError: (error) => {
      const msg = getErrorMessage(error, "The document action could not be completed.");
      // Backend throws this from the journal/ledger layer during "post".
      if (msg.toLowerCase().includes("non-zero lines") || msg.toLowerCase().includes("non zero lines")) {
        toast.error("Posting a document creates journal entries automatically. This document total is 0, so the system cannot create any non-zero journal lines. Enter non-zero Unit price/Quantity on the lines, then approve and try again.");
      } else {
        toast.error(msg);
      }
      setBusyId(null);
    },
  });

  const anyBusy = busyId !== null;
  const contactList = contacts.data?.data ?? [];
  const accountList = accounts.data?.data ?? [];
  const bankAccounts = accountList.filter((account) => account.is_bank);
  const title = group === "sales" ? "Sales and receivables" : "Purchases and payables";
  const description = group === "sales" ? "Move quotes and orders into tax-ready invoices, receipts, credit notes, and receivable settlements." : "Control purchase orders, supplier bills, expenses, debit notes, and payable settlements.";

  return (
    <FinanceShell title={title} description={description} actions={<>
      {canPay ? <Button variant="outline" onClick={() => setSettling(true)}><WalletCards data-icon="inline-start" aria-hidden="true" />{group === "sales" ? "Receive money" : "Pay bills"}</Button> : null}
      {canManage ? <DocumentFormDialog mode="create" group={group} open={createOpen} onOpenChange={setCreateOpen} contacts={contactList} accounts={accountList} busy={create.isPending} baseCurrency={baseCurrency} defaultTax={group === "sales" && year.data?.sector === "private" && year.data.tax_settings.is_vat_registered ? 15 : 0} onSubmit={(payload) => create.mutate(payload)} /> : null}
    </>}>
      <Card>
        <CardHeader><CardTitle>{group === "sales" ? "Sales document register" : "Purchase document register"}</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field><FieldLabel htmlFor="doc-search">Search</FieldLabel><Input id="doc-search" type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Document number or reference" /></Field>
            <Field><FieldLabel htmlFor="doc-status-filter">Status</FieldLabel><NativeSelect id="doc-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><NativeSelectOption value="">All statuses</NativeSelectOption><NativeSelectOption value="draft">Draft</NativeSelectOption><NativeSelectOption value="approved">Approved</NativeSelectOption><NativeSelectOption value="posted">Posted</NativeSelectOption><NativeSelectOption value="partially_paid">Partially paid</NativeSelectOption><NativeSelectOption value="paid">Paid</NativeSelectOption><NativeSelectOption value="voided">Voided</NativeSelectOption></NativeSelect></Field>
            <Field><FieldLabel htmlFor="doc-type-filter">Document type</FieldLabel><NativeSelect id="doc-type-filter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><NativeSelectOption value="">All types</NativeSelectOption>{types[group].map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
          </div>
          {query.isPending ? <FinanceTableSkeleton rows={6} cols={7} /> : query.isError ? <FinanceError error={query.error} /> : (
            <FinanceTable<FinanceDocument>
              caption={`${title} documents, newest first.`}
              rows={query.data.data}
              getKey={(row) => row.id}
              onRowClick={(row) => {
                if (anyBusy) return;
                setDetailDocId(row.id);
                setDetailOpen(true);
              }}
              columns={[
        { key: "number", label: "Document", render: (row) => <div className="flex flex-col gap-1"><span className="font-mono font-medium">{row.number}</span><span className="text-xs text-muted-foreground">{row.type.replaceAll("_", " ")}</span></div> },
        { key: "contact", label: group === "sales" ? "Customer" : "Vendor", render: (row) => row.contact?.name || "Not assigned" },
        { key: "date", label: "Date", render: (row) => row.document_date?.slice(0, 10) },
        { key: "total", label: "Total", align: "right", render: (row) => <Money value={row.total} currency={row.currency} /> },
        { key: "balance", label: "Balance", align: "right", render: (row) => <Money value={Number(row.total) - Number(row.paid_amount)} currency={row.currency} /> },
        { key: "status", label: "Status", render: (row) => <FinanceStatus value={row.status} /> },
                { key: "actions", label: "", align: "right", render: (row) => {
                  const isThisRow = busyId === row.id;
                  const items: Array<{ label: string; icon: React.ReactNode; onClick: () => void; variant?: "destructive" }> = [];

                  if (row.status === "draft" && canManage) {
                    items.push({ label: "Edit", icon: <Edit className="h-4 w-4" />, onClick: () => setEditDoc(row) });
                  }
                  if (row.status === "draft" && canApprove) {
                    items.push({ label: "Approve", icon: <Check className="h-4 w-4" />, onClick: () => action.mutate({ document: row, action: "approve" }) });
                  }
                  if (row.status === "approved" && canApprove) {
                    items.push({
                      label: "Post",
                      icon: <Send className="h-4 w-4" />,
                      onClick: () => {
                        const total = Number(row.total);
                        if (!Number.isFinite(total) || total <= 0) {
                          toast.error("Posting requires non-zero line amounts. Check Unit price/Quantity in the document (total is 0), then create a new Draft and post it.");
                          return;
                        }
                        action.mutate({ document: row, action: "post" });
                      },
                    });
                  }
                  if (["posted", "partially_paid"].includes(row.status) && canPay && ["sales_invoice", "purchase_bill"].includes(row.type)) {
                    items.push({ label: "Record payment", icon: <WalletCards className="h-4 w-4" />, onClick: () => setPaying(row) });
                  }
                  if (canPay && row.status !== "voided" && row.status !== "draft" && receivables.includes(row.type) && row.journal_id && leftOf(row) > 0) {
                    items.push({ label: "Use against invoices", icon: <Link2 className="h-4 w-4" />, onClick: () => setApplying(row) });
                  }
                  if (canManage && !["draft", "voided"].includes(row.status)) {
                    for (const [type, label] of conversions[row.type] ?? []) {
                      items.push({ label, icon: <ArrowRightLeft className="h-4 w-4" />, onClick: () => { setBusyId(row.id); extra.mutate({ task: () => financeApi.convertDocument(row.id, type), done: (made) => `${made.number} is ready as a draft.` }); } });
                    }
                    if (["sales_invoice", "credit_note"].includes(row.type)) items.push({ label: "E-invoice numbers", icon: <Hash className="h-4 w-4" />, onClick: () => setRegistering(row) });
                  }
                  items.push({ label: "Download PDF", icon: <Download className="h-4 w-4" />, onClick: () => setPrinting(row) });
                  if (!["draft", "voided"].includes(row.status) && canApprove) {
                    items.push({ label: "Void", icon: <Ban className="h-4 w-4" />, onClick: () => setVoiding(row), variant: "destructive" });
                  }
                  if (row.status === "draft" && canManage) {
                    items.push({ label: "Delete", icon: <Trash2 className="h-4 w-4" />, onClick: () => setDeleteTarget(row), variant: "destructive" });
                  }

                  return (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={anyBusy}>
                          {isThisRow ? <BusyLabel busy={true}>{" "}</BusyLabel> : <MoreVertical className="h-4 w-4" />}
                          <span className="sr-only">Actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {items.map((item, i) => {
                          const needsSeparator = item.variant === "destructive" && i > 0;
                          return (
                            <span key={item.label}>
                              {needsSeparator && <DropdownMenuSeparator />}
                              <DropdownMenuItem disabled={anyBusy} onClick={item.onClick} className={item.variant === "destructive" ? "text-destructive focus:text-destructive" : ""}>
                                {item.icon}
                                {item.label}
                              </DropdownMenuItem>
                            </span>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                }},
              ]}
            />
          )}
        </CardContent>
      </Card>

      {/* Edit dialog */}
      <DocumentFormDialog
        key={editDoc?.id ?? "none"}
        mode="edit"
        group={group}
        open={editDoc !== null}
        onOpenChange={(open) => { if (!open) setEditDoc(null); }}
        contacts={contactList}
        accounts={accountList}
        busy={update.isPending}
        baseCurrency={baseCurrency}
        defaultTax={0}
        document={editDoc}
        onSubmit={(payload) => editDoc && update.mutate({ id: editDoc.id, payload })}
      />

      {/* Delete confirmation */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete document</DialogTitle>
            <DialogDescription>Are you sure you want to delete &ldquo;{deleteTarget?.number}&rdquo;? Only draft documents can be deleted. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => { if (deleteTarget) { setBusyId(deleteTarget.id); remove.mutate(deleteTarget.id); } }}>
              <BusyLabel busy={remove.isPending}>Delete</BusyLabel>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={voiding !== null} onOpenChange={(open) => { if (!open) setVoiding(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void {voiding?.number}</DialogTitle>
            <DialogDescription>A reversing entry takes it out of the books and the document stays in the list as void. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoiding(null)}>Cancel</Button>
            <Button variant="destructive" disabled={action.isPending} onClick={() => voiding && action.mutate({ document: voiding, action: "void" })}><BusyLabel busy={action.isPending}>Void document</BusyLabel></Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PaymentDialog key={`pay-${paying?.id}`} document={paying} accounts={bankAccounts} baseCurrency={baseCurrency} busy={action.isPending} onOpenChange={(next) => { if (!next) setPaying(null); }} onSubmit={(payload) => { if (paying) action.mutate({ document: paying, action: "pay", payload }); }} />
      {settling ? <SettleDialog open group={group} contacts={contactList} accounts={bankAccounts} baseCurrency={baseCurrency} busy={extra.isPending} onOpenChange={setSettling} onSubmit={(payload) => extra.mutate({ task: () => financeApi.settle(payload), done: (made) => `${made.number} recorded.` })} /> : null}
      <ApplyDialog key={`apply-${applying?.id}`} document={applying} busy={extra.isPending} onOpenChange={(next) => { if (!next) setApplying(null); }} onSubmit={(allocations) => { if (applying) extra.mutate({ task: () => financeApi.applyDocument(applying.id, allocations), done: (made) => `${made.number} was used.` }); }} />
      <EinvoiceDialog key={`irn-${registering?.id}`} document={registering} busy={extra.isPending} onOpenChange={(next) => { if (!next) setRegistering(null); }} onSubmit={(payload) => { if (registering) extra.mutate({ task: () => financeOperationsApi.registerEinvoice(registering.id, payload), done: () => "E-invoice numbers saved." }); }} />

      {printing ? <PrintDocumentDialog kind={["sales_quote", "sales_order", "sales_invoice", "customer_receipt", "credit_note"].includes(printing.type) ? "sales" : "purchases"} path={`/finance/documents/${printing.id}/pdf`} filename={`${printing.number}.pdf`} canSeal={canManage} sealNote={printing.status === "draft" ? "A draft cannot be stamped. Approve it first." : printing.status === "voided" ? "A voided document cannot be stamped." : undefined} onClose={() => setPrinting(null)} /> : null}

      {/* Details dialog */}
      <Dialog
        open={detailOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDetailOpen(false);
            setDetailDocId(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Document details</DialogTitle>
            <DialogDescription>View posting and settlement context for this document.</DialogDescription>
          </DialogHeader>

          {detailQuery.isPending ? (
            <div className="py-4 text-muted-foreground">Loading…</div>
          ) : detailQuery.isError ? (
            <FinanceError error={detailQuery.error} />
          ) : detailQuery.data ? (
            <div className="flex flex-col gap-6 pb-2">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div><div className="text-sm text-muted-foreground">Document</div><div className="font-mono font-medium">{detailQuery.data.number}</div></div>
                <div><div className="text-sm text-muted-foreground">Type</div><div className="font-medium">{detailQuery.data.type.replaceAll("_", " ")}</div></div>
                <div><div className="text-sm text-muted-foreground">Status</div><div><FinanceStatus value={detailQuery.data.status} /></div></div>
                <div><div className="text-sm text-muted-foreground">Date</div><div className="font-medium">{detailQuery.data.document_date?.slice(0, 10)}</div></div>
                <div><div className="text-sm text-muted-foreground">Contact</div><div className="font-medium">{detailQuery.data.contact?.name || "Not assigned"}</div></div>
                <div><div className="text-sm text-muted-foreground">Bank account</div><div className="font-medium">{detailQuery.data.bank_account ? `${detailQuery.data.bank_account.code} · ${detailQuery.data.bank_account.name}` : "System default / not set"}</div></div>
                <div><div className="text-sm text-muted-foreground">Total</div><div className="font-medium"><Money value={detailQuery.data.total} currency={detailQuery.data.currency} /></div></div>
                <div><div className="text-sm text-muted-foreground">Paid</div><div className="font-medium"><Money value={detailQuery.data.paid_amount} currency={detailQuery.data.currency} /></div></div>
              </div>

              <div className="rounded-md border">
                <div className="border-b px-3 py-2 text-sm font-medium">Document lines</div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="px-3 py-2 text-left font-medium">Description</th>
                        <th className="px-3 py-2 text-right font-medium">Qty</th>
                        <th className="px-3 py-2 text-right font-medium">Unit price</th>
                        <th className="px-3 py-2 text-right font-medium">Tax %</th>
                        <th className="px-3 py-2 text-right font-medium">Line total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailQuery.data.items.map((line, index) => (
                        <tr key={index} className="border-b last:border-b-0">
                          <td className="px-3 py-2">{line.description}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{line.quantity}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{Number(line.unit_price).toFixed(2)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{line.tax_rate ?? 0}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{Number(line.line_total ?? 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <RelatedDocuments document={detailQuery.data} />

              <div className="rounded-md border">
                <div className="border-b px-3 py-2 text-sm font-medium">Posting journal</div>
                {!detailQuery.data.journal?.lines?.length ? (
                  <div className="px-3 py-3 text-sm text-muted-foreground">No posted journal lines yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="px-3 py-2 text-left font-medium">Account</th>
                          <th className="px-3 py-2 text-left font-medium">Description</th>
                          <th className="px-3 py-2 text-right font-medium">Debit</th>
                          <th className="px-3 py-2 text-right font-medium">Credit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailQuery.data.journal.lines.map((line) => (
                          <tr key={line.id} className="border-b last:border-b-0">
                            <td className="px-3 py-2">{line.account ? `${line.account.code} · ${line.account.name}` : line.account_id}</td>
                            <td className="px-3 py-2">{line.description || "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{Number(line.debit).toFixed(2)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{Number(line.credit).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </FinanceShell>
  );
}

/** Where the document came from, what was made of it, and what paid it. */
function RelatedDocuments({ document }: { document: FinanceDocument }) {
  const rows = [
    ...(document.parent ? [{ key: "parent", label: "Made from", number: document.parent.number, note: "", amount: null as string | null }] : []),
    ...(document.children ?? []).map((child) => ({ key: `child-${child.id}`, label: child.type.replaceAll("_", " "), number: child.number, note: child.status?.replaceAll("_", " ") ?? "", amount: null })),
    ...(document.settlements ?? []).map((row) => ({ key: `paid-${row.id}`, label: "Settled by", number: row.payment?.number ?? "", note: [row.payment?.document_date?.slice(0, 10), row.payment?.payment_reference, Number(row.withholding_amount) + Number(row.vat_withheld_amount) > 0 ? "with tax kept back" : null].filter(Boolean).join(", "), amount: row.amount })),
    ...(document.allocations ?? []).map((row) => ({ key: `used-${row.id}`, label: "Used for", number: row.document?.number ?? "", note: row.document?.document_date?.slice(0, 10) ?? "", amount: row.amount })),
  ];
  const facts = [["Income tax to withhold", document.withholding_amount], ["VAT to withhold", document.vat_withholding_amount]].filter(([, value]) => Number(value) > 0);
  const numbers = [["Fiscal receipt", document.fiscal_receipt_number], ["Machine", document.fiscal_machine_number], ["IRN", document.einvoice_reference], ["RRN", document.einvoice_receipt_number], ["Certificate", document.withholding_certificate], ["Payment reference", document.payment_reference]].filter(([, value]) => value);
  if (!rows.length && !facts.length && !numbers.length) return null;
  return (
    <div className="rounded-md border text-sm">
      <div className="border-b px-3 py-2 font-medium">Payments, taxes and related documents</div>
      <dl className="divide-y">
        {facts.map(([label, value]) => <div key={label} className="flex justify-between gap-3 px-3 py-2"><dt className="text-muted-foreground">{label}</dt><dd><Money value={value} currency={document.currency} /></dd></div>)}
        {numbers.map(([label, value]) => <div key={label} className="flex justify-between gap-3 px-3 py-2"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-all text-right font-mono">{value}</dd></div>)}
        {rows.map((row) => <div key={row.key} className="flex flex-wrap justify-between gap-x-3 px-3 py-2"><dt className="text-muted-foreground"><span className="capitalize">{row.label}</span> <span className="font-mono text-foreground">{row.number}</span>{row.note ? `, ${row.note}` : ""}</dt>{row.amount ? <dd><Money value={row.amount} currency={document.currency} /></dd> : null}</div>)}
      </dl>
    </div>
  );
}

function DocumentFormDialog({ mode, group, open, onOpenChange, contacts, accounts, busy, onSubmit, baseCurrency, defaultTax, document: doc }: {
  mode: "create" | "edit";
  group: "sales" | "purchases";
  open: boolean;
  onOpenChange: (value: boolean) => void;
  contacts: FinanceContact[];
  accounts: FinanceAccount[];
  busy: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  baseCurrency: string;
  defaultTax: number;
  document?: FinanceDocument | null;
}) {
  const [currency, setCurrency] = useState(doc?.currency ?? "");
  const usedCurrency = currency || baseCurrency;
  const [lineIds, setLineIds] = useState<number[]>(() => doc?.items?.length ? doc.items.map((_, i) => i) : [0]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const items = lineIds.map((id) => ({
      description: values.get(`description_${id}`),
      quantity: Number(values.get(`quantity_${id}`) || 1),
      unit_price: Number(values.get(`unit_price_${id}`) || 0),
      discount: Number(values.get(`discount_${id}`) || 0),
      tax_rate: Number(values.get(`tax_rate_${id}`) || 0),
      account_id: values.get(`account_${id}`) ? Number(values.get(`account_${id}`)) : undefined,
    }));
    onSubmit({
      type: values.get("type"),
      contact_id: values.get("contact_id") ? Number(values.get("contact_id")) : null,
      document_date: values.get("document_date"),
      due_date: values.get("due_date") || null,
      currency: usedCurrency,
      exchange_rate: values.get("exchange_rate") ? Number(values.get("exchange_rate")) : null,
      fiscal_receipt_number: values.get("fiscal_receipt_number") || null,
      fiscal_machine_number: values.get("fiscal_machine_number") || null,
      payment_reference: values.get("payment_reference") || null,
      bank_account_id: values.get("bank_account_id") ? Number(values.get("bank_account_id")) : null,
      reference: values.get("reference") || null,
      goods_receipt_reference: values.get("goods_receipt_reference") || null,
      tax_invoice_type: values.get("tax_invoice_type") || "standard",
      supply_category: values.get("supply_category") || "goods",
      payment_method: values.get("payment_method") || null,
      notes: values.get("notes") || null,
      items,
    });
  }

  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (v && !isEdit) setLineIds([0]); onOpenChange(v); }}>
      {!isEdit && (
        <DialogTrigger asChild>
          <Button><Plus data-icon="inline-start" aria-hidden="true" />New document</Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit document" : `Create ${group === "sales" ? "sales" : "purchase"} document`}</DialogTitle>
            <DialogDescription>{isEdit ? "Update draft document details. Only draft documents can be edited." : "Totals and VAT are calculated by the server from the line details. Required fields are marked."}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field>
                <FieldLabel htmlFor="document-type">Document type (required)</FieldLabel>
                <NativeSelect id="document-type" name="type" required defaultValue={doc?.type ?? (group === "sales" ? "sales_invoice" : "purchase_bill")}>
                  {types[group].map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="document-contact">{group === "sales" ? "Customer" : "Vendor"}</FieldLabel>
                <NativeSelect id="document-contact" name="contact_id" defaultValue={doc?.contact_id ? String(doc.contact_id) : ""}>
                  <NativeSelectOption value="">Not assigned</NativeSelectOption>
                  {contacts.map((c) => <NativeSelectOption key={c.id} value={String(c.id)}>{c.code} · {c.name}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="document-date">Document date (required)</FieldLabel>
                <Input id="document-date" name="document_date" type="date" required defaultValue={doc?.document_date?.slice(0, 10) ?? today()} />
              </Field>
              <Field>
                <FieldLabel htmlFor="document-due">Due date</FieldLabel>
                <Input id="document-due" name="due_date" type="date" defaultValue={doc?.due_date?.slice(0, 10) ?? ""} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field><FieldLabel htmlFor="document-reference">Reference</FieldLabel><Input id="document-reference" name="reference" defaultValue={doc?.reference ?? ""} /></Field>
              <Field><FieldLabel htmlFor="document-currency">Currency</FieldLabel><Input id="document-currency" name="currency" value={usedCurrency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} required minLength={3} maxLength={3} /></Field>
              <Field>
                <FieldLabel htmlFor="document-bank">Cash or bank account</FieldLabel>
                <NativeSelect id="document-bank" name="bank_account_id" defaultValue={doc?.bank_account_id ? String(doc.bank_account_id) : ""}>
                  <NativeSelectOption value="">Use system default</NativeSelectOption>
                  {accounts.filter((a) => a.is_bank).map((a) => <NativeSelectOption key={a.id} value={String(a.id)}>{a.code} · {a.name}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field>
                <FieldLabel htmlFor="document-tax-invoice-type">Tax invoice type</FieldLabel>
                <NativeSelect id="document-tax-invoice-type" name="tax_invoice_type" defaultValue={doc?.tax_invoice_type ?? "standard"}>
                  <NativeSelectOption value="standard">Standard tax invoice</NativeSelectOption>
                  <NativeSelectOption value="simplified">Simplified cash or retail invoice</NativeSelectOption>
                  <NativeSelectOption value="recipient_created">Recipient-created invoice</NativeSelectOption>
                  <NativeSelectOption value="reverse_charge">Reverse-charge invoice</NativeSelectOption>
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="document-supply-category">Supply category</FieldLabel>
                <NativeSelect id="document-supply-category" name="supply_category" defaultValue={doc?.supply_category ?? "goods"}>
                  <NativeSelectOption value="goods">Goods</NativeSelectOption>
                  <NativeSelectOption value="services">Services</NativeSelectOption>
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="document-payment-method">Expected payment method</FieldLabel>
                <NativeSelect id="document-payment-method" name="payment_method" defaultValue={doc?.payment_method ?? "bank_transfer"}>
                  <NativeSelectOption value="bank_transfer">Bank transfer</NativeSelectOption>
                  <NativeSelectOption value="account_payee_cheque">Account-payee cheque</NativeSelectOption>
                  <NativeSelectOption value="nbe_authorized">NBE-authorized payment</NativeSelectOption>
                  <NativeSelectOption value="cash">Cash</NativeSelectOption>
                </NativeSelect>
              </Field>
              {group === "purchases" ? <Field>
                <FieldLabel htmlFor="document-goods-receipt">Goods receipt reference</FieldLabel>
                <Input id="document-goods-receipt" name="goods_receipt_reference" defaultValue={doc?.goods_receipt_reference ?? ""} />
                <FieldDescription>Required with a purchase-order reference for three-way matching.</FieldDescription>
              </Field> : null}
              <Field><FieldLabel htmlFor="document-fiscal-receipt">Fiscal receipt number</FieldLabel><Input id="document-fiscal-receipt" name="fiscal_receipt_number" maxLength={80} defaultValue={doc?.fiscal_receipt_number ?? ""} /></Field>
              <Field><FieldLabel htmlFor="document-fiscal-machine">Cash register machine number</FieldLabel><Input id="document-fiscal-machine" name="fiscal_machine_number" maxLength={80} defaultValue={doc?.fiscal_machine_number ?? ""} /></Field>
              <Field><FieldLabel htmlFor="document-payment-reference">Cheque or transfer number</FieldLabel><Input id="document-payment-reference" name="payment_reference" maxLength={120} defaultValue={doc?.payment_reference ?? ""} /></Field>
              {usedCurrency.length === 3 && usedCurrency !== baseCurrency ? <Field><FieldLabel htmlFor="document-rate">{baseCurrency} for one {usedCurrency}</FieldLabel><Input id="document-rate" name="exchange_rate" type="number" min="0" step="any" defaultValue={doc && Number(doc.exchange_rate) !== 1 ? Number(doc.exchange_rate) : ""} /><FieldDescription>Leave empty to use the rate saved for this date.</FieldDescription></Field> : null}
            </div>
            <FieldSet>
              <FieldLegend>Document lines (required)</FieldLegend>
              <FieldDescription>Add item descriptions, quantities, unit prices, discounts, and VAT rates. Choose the account when a line is not ordinary sales or expense.</FieldDescription>
              <div className="flex flex-col gap-4">
                {lineIds.map((id, index) => {
                  const line = doc?.items?.[id];
                  return (
                    <Card key={id}>
                      <CardHeader>
                        <div className="flex items-center justify-between gap-3">
                          <CardTitle>Line {index + 1}</CardTitle>
                          {lineIds.length > 1 ? <Button type="button" variant="ghost" size="sm" onClick={() => setLineIds((cur) => cur.filter((v) => v !== id))}><Trash2 data-icon="inline-start" aria-hidden="true" />Remove</Button> : null}
                        </div>
                      </CardHeader>
                      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                        <Field className="lg:col-span-2"><FieldLabel htmlFor={`document-description-${id}`}>Description (required)</FieldLabel><Input id={`document-description-${id}`} name={`description_${id}`} required defaultValue={line?.description ?? ""} /></Field>
                        <Field><FieldLabel htmlFor={`document-quantity-${id}`}>Quantity</FieldLabel><Input id={`document-quantity-${id}`} name={`quantity_${id}`} type="number" min="0.001" step="0.001" defaultValue={line?.quantity ?? 1} required /></Field>
                        <Field><FieldLabel htmlFor={`document-price-${id}`}>Unit price</FieldLabel><Input id={`document-price-${id}`} name={`unit_price_${id}`} type="number" min="0" step="0.01" defaultValue={line?.unit_price ?? 0} required /></Field>
                        <Field><FieldLabel htmlFor={`document-discount-${id}`}>Discount</FieldLabel><Input id={`document-discount-${id}`} name={`discount_${id}`} type="number" min="0" step="0.01" defaultValue={line?.discount ?? 0} /></Field>
                        <Field><FieldLabel htmlFor={`document-tax-${id}`}>VAT %</FieldLabel><Input id={`document-tax-${id}`} name={`tax_rate_${id}`} type="number" min="0" max="100" step="0.01" defaultValue={line?.tax_rate ?? defaultTax} /></Field>
                        {(
                          <Field className="lg:col-span-3">
                            <FieldLabel htmlFor={`document-account-${id}`}>Posting account</FieldLabel>
                            <NativeSelect id={`document-account-${id}`} name={`account_${id}`} defaultValue={line?.account_id ? String(line.account_id) : ""}>
                              <NativeSelectOption value="">{group === "purchases" ? "General expense" : "General sales"}</NativeSelectOption>
                              {accounts.filter((a) => !a.is_control && !a.is_bank && (group === "purchases" ? ["asset", "expense"] : ["revenue", "liability"]).includes(a.type)).map((a) => <NativeSelectOption key={a.id} value={String(a.id)}>{a.code} · {a.name}</NativeSelectOption>)}
                            </NativeSelect>
                          </Field>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <Button type="button" variant="outline" onClick={() => setLineIds((cur) => [...cur, Math.max(...cur) + 1])}>
                <Plus data-icon="inline-start" aria-hidden="true" />Add line
              </Button>
            </FieldSet>
            <Field><FieldLabel htmlFor="document-notes">Notes</FieldLabel><Input id="document-notes" name="notes" defaultValue={doc?.notes ?? ""} /></Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              <BusyLabel busy={busy}>{isEdit ? "Save changes" : "Create document"}</BusyLabel>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
