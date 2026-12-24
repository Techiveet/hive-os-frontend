"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { storeApi, type StoreGood } from "@/modules/inventory/api/store";
import { GoodPicker } from "@/modules/inventory/pages/components/voucher-form";
import api from "@/modules/shared/api/http";
import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";

const uses: Record<string, string[]> = { stock_card: ["good", "from", "to"], bin_card: ["good", "place", "from", "to"], movement: ["from", "to"], usage: ["from", "to"], expiry: ["days"], slow_moving: ["days"] };
const wholeStore = new Set(["reorder", "valuation", "ageing"]);
const counted = /quantity|on_hand|available|reserved|received|issued|balance_qty|level|_qty|adjusted|suggested|days_/;
const headline = (key: string) => { const words = key.replaceAll("_", " "); return words.charAt(0).toUpperCase() + words.slice(1); };
const show = (value: string | number | null, key: string) => value === null || value === "" ? "—" : typeof value === "number" ? new Intl.NumberFormat("en-ET", counted.test(key) ? { maximumFractionDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) : value;

export default function StoreReportsPage() {
  const [report, setReport] = useState("stock_on_hand");
  const [filters, setFilters] = useState({ warehouse_id: "", location_id: "", from: "", to: "", days: "90" });
  const [good, setGood] = useState<StoreGood | null>(null);
  const [printing, setPrinting] = useState(false);
  const [busy, setBusy] = useState(false);
  const { hasAnyPermission } = usePermissions();
  const options = useQuery({ queryKey: ["store", "options"], queryFn: storeApi.options });
  const reports = useQuery({ queryKey: ["store", "reports"], queryFn: storeApi.reports });
  const has = (filter: string) => uses[report]?.includes(filter) ?? false;
  const store = options.data?.warehouses.find((warehouse) => String(warehouse.id) === filters.warehouse_id);
  const params = {
    warehouse_id: wholeStore.has(report) ? undefined : filters.warehouse_id || undefined, location_id: has("place") ? filters.location_id || undefined : undefined, good_id: has("good") ? good?.id : undefined,
    from: has("from") ? filters.from || undefined : undefined, to: has("to") ? filters.to || undefined : undefined, days: has("days") ? filters.days || undefined : undefined,
  };
  const ready = !has("good") || good !== null;
  const query = useQuery({ queryKey: ["store", "report", report, params], queryFn: () => storeApi.report(report, params), enabled: ready });
  const set = (change: Partial<typeof filters>) => setFilters((now) => ({ ...now, ...change }));
  const rows = query.data?.rows ?? [];
  const columns = Object.keys(rows[0] ?? {}).filter((key) => key !== "row_type");

  async function download(format: "xlsx" | "csv") {
    setBusy(true);
    try {
      const file = await api.get<Blob>(`/inventory/store/reports/${report}/export/${format}`, { params, responseType: "blob" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file.data);
      link.download = `${report.replaceAll("_", "-")}.${format}`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      toast.error("The report could not be downloaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-2xl font-semibold">Stock reports</h1><p className="max-w-prose text-sm text-muted-foreground">What is in the store, what moved, what to order and what the stock is worth.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || !query.data} onClick={() => void download("xlsx")}><FileSpreadsheet aria-hidden="true" />Excel</Button>
          <Button variant="outline" disabled={busy || !query.data} onClick={() => void download("csv")}><FileSpreadsheet aria-hidden="true" />CSV</Button>
          <Button disabled={!query.data} onClick={() => setPrinting(true)}><Printer aria-hidden="true" />PDF</Button>
        </div>
      </header>
      <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-sm">Report<NativeSelect value={report} onChange={(event) => setReport(event.target.value)}>{reports.data?.map((item) => <NativeSelectOption key={item.key} value={item.key}>{item.title}</NativeSelectOption>)}</NativeSelect></label>
          {!wholeStore.has(report) ? <label className="grid gap-1 text-sm">Store<NativeSelect value={filters.warehouse_id} onChange={(event) => set({ warehouse_id: event.target.value, location_id: "" })}><NativeSelectOption value="">All stores</NativeSelectOption>{options.data?.warehouses.map((warehouse) => <NativeSelectOption key={warehouse.id} value={String(warehouse.id)}>{warehouse.name}</NativeSelectOption>)}</NativeSelect></label> : null}
          {has("place") && store ? <label className="grid gap-1 text-sm">Place<NativeSelect value={filters.location_id} onChange={(event) => set({ location_id: event.target.value })}><NativeSelectOption value="">The whole store</NativeSelectOption>{store.locations.map((place) => <NativeSelectOption key={place.id} value={String(place.id)}>{place.code}</NativeSelectOption>)}</NativeSelect></label> : null}
          {has("from") ? <label className="grid gap-1 text-sm">From<Input type="date" value={filters.from} onChange={(event) => set({ from: event.target.value })} /></label> : null}
          {has("to") ? <label className="grid gap-1 text-sm">To<Input type="date" min={filters.from} value={filters.to} onChange={(event) => set({ to: event.target.value })} /></label> : null}
          {has("days") ? <label className="grid gap-1 text-sm">{report === "expiry" ? "Days ahead" : "Days without an issue"}<Input type="number" min={1} max={3650} value={filters.days} onChange={(event) => set({ days: event.target.value })} /></label> : null}
        </div>
        {has("good") ? good ? <p className="flex flex-wrap items-center gap-3">{good.name}<Button variant="outline" onClick={() => setGood(null)}>Choose other goods</Button></p> : <GoodPicker label="Choose the goods by name, code or barcode" onPick={setGood} /> : null}
      </section>
      {!ready ? null : query.isError ? <p role="alert">{getErrorMessage(query.error, "The report could not be prepared.")}</p> : !query.data ? <p role="status">Preparing the report…</p> : (
        <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
          <div className="flex flex-wrap items-baseline justify-between gap-3"><div><h2 className="text-lg font-semibold">{query.data.title}</h2>{query.data.about ? <p className="text-sm text-muted-foreground">{query.data.about}</p> : null}</div>
            <dl className="flex flex-wrap gap-6 text-sm">{Object.entries(query.data.totals).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{typeof value === "number" && label.includes("value") ? `ETB ${show(value, "value")}` : value}</dd></div>)}</dl></div>
          {rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">Nothing to show for this choice.</p> : (
            <Table>
              <TableHeader><TableRow>{columns.map((key) => <TableHead key={key} className={rows.some((row) => typeof row[key] === "number") ? "text-right" : undefined}>{headline(key)}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{rows.map((row, index) => <TableRow key={index} className={row.row_type === "total" ? "font-semibold" : undefined}>{columns.map((key) => <TableCell key={key} className={rows.some((other) => typeof other[key] === "number") ? "text-right tabular-nums" : undefined}>{row.row_type === "total" && row[key] === null ? "" : show(row[key], key)}</TableCell>)}</TableRow>)}</TableBody>
            </Table>
          )}
        </section>
      )}
      {printing ? <PrintDocumentDialog kind="inventory_reports" path={`/inventory/store/reports/${report}/export/pdf`} params={params} filename={`${report.replaceAll("_", "-")}.pdf`} canSeal={hasAnyPermission(["manage_inventory"])} onClose={() => setPrinting(false)} /> : null}
    </div>
  );
}
