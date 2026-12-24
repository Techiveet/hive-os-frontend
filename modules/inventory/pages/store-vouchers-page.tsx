"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { storeApi, type StoreOptions, type Voucher, type VoucherKind, type VoucherStatus } from "@/modules/inventory/api/store";
import { VoucherForm } from "@/modules/inventory/pages/components/voucher-form";
import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";

const statuses: Record<VoucherStatus, string> = { draft: "Draft", approved: "Approved", sent: "On the way", posted: "Done", cancelled: "Cancelled" };
const amount = (value: number | null | undefined, digits = 4) => (value === null || value === undefined ? "—" : new Intl.NumberFormat("en-ET", { maximumFractionDigits: digits, minimumFractionDigits: digits === 2 ? 2 : 0 }).format(value));

type Editing = { kind: VoucherKind; voucher?: Voucher; from?: Voucher };

export default function StoreVouchersPage() {
  const router = useRouter();
  const chosen = Number(useSearchParams().get("voucher")) || null;
  const [editing, setEditing] = useState<Editing | null>(null);
  const { hasAnyPermission } = usePermissions();
  const writes = hasAnyPermission(["manage_inventory", "manage_store_vouchers"]);
  const asks = writes || hasAnyPermission(["request_store_goods"]);
  const options = useQuery({ queryKey: ["store", "options"], queryFn: storeApi.options });
  const open = (id: number | null) => { setEditing(null); router.push(id ? `/dashboard/inventory/store?voucher=${id}` : "/dashboard/inventory/store"); };

  if (options.isError) return <p role="alert" className="p-6">{getErrorMessage(options.error, "The store could not be opened.")}</p>;
  if (!options.data) return <p role="status" className="p-6">Loading the store…</p>;
  const kinds = (Object.entries(options.data.kinds) as [VoucherKind, string][]).filter(([kind]) => writes || kind === "requisition");

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Store vouchers</h1>
          <p className="max-w-prose text-sm text-muted-foreground">Everything that comes into the store, leaves it or moves inside it, with its paper.</p>
        </div>
        {chosen || editing ? (
          <Button variant="outline" onClick={() => open(null)}><ArrowLeft aria-hidden="true" />All vouchers</Button>
        ) : asks ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button><Plus aria-hidden="true" />New voucher</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{kinds.map(([kind, label]) => <DropdownMenuItem key={kind} className="min-h-11" onSelect={() => setEditing({ kind })}>{label}</DropdownMenuItem>)}</DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </header>
      {editing ? <VoucherForm key={`${editing.kind}-${editing.voucher?.id ?? "new"}-${editing.from?.id ?? ""}`} {...editing} options={options.data} onSaved={(voucher) => open(voucher.id)} onCancel={() => setEditing(null)} />
        : chosen ? <VoucherDetail id={chosen} options={options.data} writes={writes} onEdit={setEditing} onOpen={open} />
          : <VoucherList options={options.data} onOpen={open} />}
    </div>
  );
}

function VoucherList({ options, onOpen }: { options: StoreOptions; onOpen: (id: number) => void }) {
  const [filters, setFilters] = useState({ kind: "", status: "", search: "" });
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["store", "vouchers", filters, page], queryFn: () => storeApi.list({ kind: filters.kind || undefined, status: filters.status || undefined, search: filters.search || undefined, page }), placeholderData: (previous) => previous });
  const set = (change: Partial<typeof filters>) => { setFilters((now) => ({ ...now, ...change })); setPage(1); };

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">Kind<NativeSelect value={filters.kind} onChange={(event) => set({ kind: event.target.value })}><NativeSelectOption value="">All kinds</NativeSelectOption>{Object.entries(options.kinds).map(([kind, label]) => <NativeSelectOption key={kind} value={kind}>{label}</NativeSelectOption>)}</NativeSelect></label>
        <label className="grid gap-1 text-sm">Status<NativeSelect value={filters.status} onChange={(event) => set({ status: event.target.value })}><NativeSelectOption value="">Any status</NativeSelectOption>{Object.entries(statuses).map(([status, label]) => <NativeSelectOption key={status} value={status}>{label}</NativeSelectOption>)}</NativeSelect></label>
        <label className="grid gap-1 text-sm">Search<Input type="search" value={filters.search} placeholder="Number, supplier, department" onChange={(event) => set({ search: event.target.value })} /></label>
      </div>
      {list.isError ? <p role="alert">{getErrorMessage(list.error, "The vouchers could not be loaded.")}</p> : !list.data ? <p role="status">Loading vouchers…</p> : list.data.data.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">{filters.kind || filters.status || filters.search ? "No voucher matches this choice." : "No vouchers yet. Start with the goods you receive."}</p>
      ) : (
        <Table>
          <TableHeader><TableRow><TableHead>Number</TableHead><TableHead>Kind</TableHead><TableHead>Date</TableHead><TableHead>From or to</TableHead><TableHead>Store</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {list.data.data.map((voucher) => (
              <TableRow key={voucher.id}>
                <TableCell><button type="button" className="min-h-11 font-medium underline underline-offset-4" onClick={() => onOpen(voucher.id)}>{voucher.number}</button></TableCell>
                <TableCell>{voucher.title}</TableCell><TableCell className="tabular-nums">{voucher.voucher_date}</TableCell><TableCell>{voucher.party || voucher.to_location?.warehouse?.name || "—"}</TableCell><TableCell>{voucher.warehouse?.name}</TableCell>
                <TableCell><Badge variant={voucher.status === "posted" ? "secondary" : "outline"}>{statuses[voucher.status]}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {list.data && list.data.last_page > 1 ? (
        <div className="flex items-center justify-end gap-3 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          Page {list.data.current_page} of {list.data.last_page}
          <Button variant="outline" disabled={page >= list.data.last_page} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      ) : null}
    </section>
  );
}

function VoucherDetail({ id, options, writes, onEdit, onOpen }: { id: number; options: StoreOptions; writes: boolean; onEdit: (editing: Editing) => void; onOpen: (id: number) => void }) {
  const client = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const approves = hasAnyPermission(["manage_inventory", "approve_store_vouchers"]);
  const query = useQuery({ queryKey: ["store", "voucher", id], queryFn: () => storeApi.show(id) });
  const [paper, setPaper] = useState<"" | "gate_pass" | "damage_report" | null>(null);
  const [arrived, setArrived] = useState<Record<number, string>>({});
  const act = useMutation({
    mutationFn: ({ action, body }: { action: "approve" | "post" | "cancel" | "arrive"; body?: object }) => storeApi.act(id, action, body),
    onSuccess: (voucher) => { client.setQueryData(["store", "voucher", id], voucher); void client.invalidateQueries({ queryKey: ["store", "vouchers"] }); void client.invalidateQueries({ queryKey: ["inventory"] }); toast.success(`${voucher.number}: ${statuses[voucher.status].toLowerCase()}.`); },
    onError: (error) => toast.error(getErrorMessage(error, "The voucher could not be changed.")),
  });
  if (query.isError) return <p role="alert">{getErrorMessage(query.error, "The voucher could not be opened.")}</p>;
  if (!query.data) return <p role="status">Loading the voucher…</p>;
  const voucher = query.data;
  const { kind, status } = voucher;
  const done = status === "posted" || status === "sent";
  const costs = done && kind !== "requisition" && kind !== "transfer" && hasAnyPermission(["view_finance", "manage_finance"]);
  const mustApprove = status === "draft" && (kind === "requisition" || options.is_government);
  const canPost = writes && kind !== "requisition" && (status === "approved" || (status === "draft" && !options.is_government && approves));
  const postLabel: Partial<Record<VoucherKind, string>> = { receipt: "Receive the goods", issue: "Issue the goods", return: "Take the goods back", transfer: voucher.in_transit ? "Send the goods" : "Move the goods", supplier_return: "Send back", write_off: "Write off" };
  const facts: [string, string | null | undefined][] = [
    ["Date", voucher.voucher_date], ["Store", voucher.warehouse?.name], ["To", voucher.to_location ? `${voucher.to_location.warehouse?.name ?? ""} ${voucher.to_location.name || voucher.to_location.code}` : null],
    [kind === "receipt" || kind === "supplier_return" ? "Supplier" : "Department or person", voucher.party], ["Handled by", voucher.person], ["Reason", voucher.purpose ? options.purposes[kind]?.[voucher.purpose] ?? voucher.purpose : null],
    ["Reference", voucher.reference], ["Vehicle", voucher.vehicle], ["Approved by", voucher.approved_by?.name], ["Received by", voucher.received_by?.name],
  ];

  return (
    <div className="space-y-5">
      <section className="space-y-5 rounded-xl border bg-card p-5 text-card-foreground">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="text-xl font-semibold">{voucher.title}</h2><p className="flex items-center gap-2 text-sm">{voucher.number}<Badge variant={status === "posted" ? "secondary" : "outline"}>{statuses[status]}</Badge></p></div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setPaper("")}><Printer aria-hidden="true" />Print</Button>
            {done && ["issue", "transfer", "supplier_return", "write_off"].includes(kind) ? <Button variant="outline" onClick={() => setPaper("gate_pass")}>Gate pass</Button> : null}
            {status === "posted" && kind === "receipt" && voucher.lines.some((line) => line.rejected_quantity > 0) ? <Button variant="outline" onClick={() => setPaper("damage_report")}>Damage report</Button> : null}
            {status === "draft" && (writes || kind === "requisition") ? <Button variant="outline" onClick={() => onEdit({ kind, voucher })}>Edit</Button> : null}
            {["draft", "approved"].includes(status) && writes ? <Button variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ action: "cancel" })}>Cancel voucher</Button> : null}
            {status === "draft" && approves ? <Button variant={mustApprove ? "default" : "outline"} disabled={act.isPending} onClick={() => act.mutate({ action: "approve" })}>Approve</Button> : null}
            {canPost ? <Button disabled={act.isPending} onClick={() => act.mutate({ action: "post" })}>{act.isPending ? "Working…" : postLabel[kind]}</Button> : null}
            {kind === "requisition" && status === "approved" && writes ? <Button onClick={() => onEdit({ kind: "issue", from: voucher })}>Issue these goods</Button> : null}
            {kind === "issue" && status === "posted" && writes ? <Button variant="outline" onClick={() => onEdit({ kind: "return", from: voucher })}>Take some back</Button> : null}
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
          {voucher.source ? <div><dt className="text-muted-foreground">Made from</dt><dd><button type="button" className="font-medium underline underline-offset-4" onClick={() => onOpen(voucher.source!.id)}>{voucher.source.number}</button></dd></div> : null}
        </dl>
        <Table>
          <TableHeader><TableRow><TableHead>Goods</TableHead><TableHead className="text-right">Quantity</TableHead>
            {kind === "requisition" ? <TableHead className="text-right">Issued</TableHead> : null}{kind === "receipt" ? <TableHead className="text-right">Rejected</TableHead> : null}
            {status === "sent" ? <TableHead>Arrived</TableHead> : voucher.received_by ? <TableHead className="text-right">Arrived</TableHead> : null}
            <TableHead>Batch, serial and place</TableHead>{costs ? <><TableHead className="text-right">Unit cost</TableHead><TableHead className="text-right">Value</TableHead></> : null}</TableRow></TableHeader>
          <TableBody>{voucher.lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell><span className="font-medium">{line.good?.name}</span><br /><span className="text-sm text-muted-foreground">{line.good?.stock_code || line.good?.sku}</span></TableCell>
              <TableCell className="text-right tabular-nums">{amount(line.quantity)} {line.good?.uom}{line.entered_uom && line.entered_uom !== line.good?.uom ? <><br /><span className="text-sm text-muted-foreground">{amount(line.entered_quantity)} {line.entered_uom}</span></> : null}</TableCell>
              {kind === "requisition" ? <TableCell className="text-right tabular-nums">{amount(line.issued_quantity)}</TableCell> : null}
              {kind === "receipt" ? <TableCell className="text-right tabular-nums">{line.rejected_quantity ? <>{amount(line.rejected_quantity)}<br /><span className="text-sm text-muted-foreground">{line.reject_reason}</span></> : "—"}</TableCell> : null}
              {status === "sent" ? <TableCell><Input aria-label={`${line.good?.name} that arrived`} className="w-28" type="number" min={0} max={line.quantity} step="any" value={arrived[line.id] ?? String(line.quantity)} onChange={(event) => setArrived((now) => ({ ...now, [line.id]: event.target.value }))} /></TableCell>
                : voucher.received_by ? <TableCell className="text-right tabular-nums">{amount(line.received_quantity)}</TableCell> : null}
              <TableCell>{line.picks?.length ? line.picks.map((pick, index) => <div key={index}>{[pick.batch_number, pick.location, line.picks!.length > 1 ? amount(pick.quantity) : null].filter(Boolean).join(", ")}</div>) : line.batch_number || "—"}{line.expiry_date ? <div className="text-sm text-muted-foreground">Expires {line.expiry_date}</div> : null}{line.serials?.length ? <div className="text-sm text-muted-foreground">{line.serials.join(", ")}</div> : null}</TableCell>
              {costs ? <><TableCell className="text-right tabular-nums">{line.quantity > 0 ? amount((line.value ?? 0) / line.quantity, 2) : "—"}</TableCell><TableCell className="text-right tabular-nums">{amount(line.value, 2)}</TableCell></> : null}
            </TableRow>
          ))}</TableBody>
        </Table>
        {status === "sent" && writes ? <div className="flex flex-wrap items-center gap-3"><Button disabled={act.isPending} onClick={() => act.mutate({ action: "arrive", body: { lines: voucher.lines.map((line) => ({ id: line.id, quantity: Number(arrived[line.id] ?? line.quantity) })) } })}>Confirm arrival</Button><p className="text-sm text-muted-foreground">Anything missing is written off as a loss on the way.</p></div> : null}
        {costs && voucher.extra_costs?.length ? <p className="text-sm">Included in the cost: {voucher.extra_costs.map((cost) => `${cost.label} ${amount(cost.amount, 2)}`).join(", ")}</p> : null}
        {costs && Number(voucher.vat_amount) > 0 ? <p className="text-sm">VAT on goods for own use: ETB {amount(Number(voucher.vat_amount), 2)}</p> : null}
        {voucher.notes ? <p className="max-w-prose text-sm">{voucher.notes}</p> : null}
      </section>
      {paper !== null ? <PrintDocumentDialog kind="store_documents" path={`/inventory/store/vouchers/${id}/pdf`} params={paper ? { paper } : undefined} filename={`${voucher.number}${paper ? `-${paper.replace("_", "-")}` : ""}.pdf`} canSeal={approves} sealNote={status === "draft" ? "A draft cannot be stamped. Approve it first." : status === "cancelled" ? "A cancelled voucher cannot be stamped." : undefined} onClose={() => setPaper(null)} /> : null}
    </div>
  );
}
