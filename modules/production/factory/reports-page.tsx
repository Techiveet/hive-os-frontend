"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import api from "@/modules/shared/api/http";
import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { factoryApi } from "./api";
import { Choose, Field, Panel, today, words } from "./parts";

const isMoney = /cost|value|price|excise|variance|tax|labour|machine$|overhead|materials$|service|waste$/;
const show = (value: string | number | null, key: string) => (value === null || value === "" ? "—" : typeof value === "number" ? new Intl.NumberFormat("en-ET", isMoney.test(key) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 4 }).format(value) : value);
const about: Record<string, string> = {
  materials_account: "The monthly account of raw materials that article 26 of the Excise Tax Proclamation 1186/2020 asks of a manufacturer: opening, received, used and closing.",
  finished_goods_account: "The monthly account of finished goods that article 26 of the Excise Tax Proclamation 1186/2020 asks of a manufacturer.",
  excise: "Excise is due when goods leave the factory, on the ex-factory price without VAT (articles 7 and 9 of Proclamation 1186/2020). The rate comes from the settings of each product, so check it against the current schedule.",
};

export default function ReportsPage() {
  const [report, setReport] = useState("production");
  const [period, setPeriod] = useState({ from: `${today().slice(0, 8)}01`, to: today() });
  const [printing, setPrinting] = useState(false);
  const [busy, setBusy] = useState(false);
  const { hasAnyPermission } = usePermissions();
  const reports = useQuery({ queryKey: ["factory", "reports"], queryFn: factoryApi.reports });
  const takes = reports.data?.find((item) => item.key === report)?.period ?? true;
  const params = takes ? period : {};
  const query = useQuery({ queryKey: ["factory", "report", report, params], queryFn: () => factoryApi.report(report, params) });
  const rows = query.data?.rows ?? [];
  const columns = Object.keys(rows[0] ?? {}).filter((key) => key !== "row_type" && !key.endsWith("_id"));
  const right = (key: string) => (rows.some((row) => typeof row[key] === "number") ? "text-right tabular-nums" : undefined);

  async function download(format: "xlsx" | "csv") {
    setBusy(true);
    try {
      const file = await api.get<Blob>(`/production/factory/reports/${report}/${format}`, { params, responseType: "blob" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file.data);
      link.download = `${report.replaceAll("_", "-")}-${period.to}.${format}`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch { toast.error("The report could not be downloaded."); } finally { setBusy(false); }
  }

  return (
    <ProductionShell title="Production reports" description="What was made, what it took, what it cost and what was lost."
      actions={<><Button variant="outline" disabled={busy || !query.data} onClick={() => void download("xlsx")}><FileSpreadsheet aria-hidden="true" />Excel</Button><Button variant="outline" disabled={busy || !query.data} onClick={() => void download("csv")}><FileSpreadsheet aria-hidden="true" />CSV</Button><Button disabled={!query.data} onClick={() => setPrinting(true)}><Printer aria-hidden="true" />PDF</Button></>}>
      <Panel><div className="grid gap-4 sm:grid-cols-3">
        <Choose label="Report" value={report} onChange={setReport} options={reports.data?.map((item) => [item.key, item.title]) ?? []} />
        {takes ? <><Field label="From"><Input type="date" value={period.from} onChange={(event) => setPeriod((now) => ({ ...now, from: event.target.value }))} /></Field><Field label="To"><Input type="date" min={period.from} value={period.to} onChange={(event) => setPeriod((now) => ({ ...now, to: event.target.value }))} /></Field></> : null}
      </div></Panel>
      {query.isError ? <p role="alert">{getErrorMessage(query.error, "The report could not be prepared.")}</p> : !query.data ? <p role="status">Preparing the report…</p> : (
        <Panel title={query.data.title} about={about[report]} action={<dl className="flex flex-wrap gap-6 text-sm">{Object.entries(query.data.totals).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{typeof value === "number" ? show(value, label.toLowerCase()) : value}</dd></div>)}</dl>}>
          {rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">Nothing in this period.</p> : (
            <Table><TableHeader><TableRow>{columns.map((key) => <TableHead key={key} className={right(key)}>{words(key)}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{rows.map((row, index) => <TableRow key={index} className={row.row_type === "total" ? "font-semibold" : undefined}>{columns.map((key) => <TableCell key={key} className={right(key)}>{show(row[key], key)}</TableCell>)}</TableRow>)}</TableBody></Table>
          )}
        </Panel>
      )}
      {printing ? <PrintDocumentDialog kind="production_reports" path={`/production/factory/reports/${report}/pdf`} params={params} filename={`${report.replaceAll("_", "-")}.pdf`} canSeal={hasAnyPermission(["manage_production"])} onClose={() => setPrinting(false)} /> : null}
    </ProductionShell>
  );
}
