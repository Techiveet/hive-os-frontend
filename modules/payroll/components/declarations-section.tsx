"use client";

import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { payrollDownload, payrollFetch } from "@/modules/payroll/api";
import type { PayMonth, StatutoryReport } from "@/modules/payroll/types";
import { PayTable, SectionHead, money, payrollKey } from "./payroll-ui";

type Cell = string | number | null;

export function DeclarationsSection({ months, canManage }: { months: PayMonth[]; canManage: boolean }) {
  const [printing, setPrinting] = useState(false);
  const current = months.find((month) => month.is_current) ?? months[0];
  const [report, setReport] = useState("income-tax");
  const [from, setFrom] = useState(current.starts_on);
  const [to, setTo] = useState(current.ends_on);
  const reports = useQuery({ queryKey: payrollKey("statutory-list"), queryFn: () => payrollFetch<{ data: { key: string; title: string; description: string }[] }>("/statutory") });
  const valid = Boolean(from && to && from <= to);
  const data = useQuery({ queryKey: payrollKey("statutory", report, from, to), enabled: valid, queryFn: () => payrollFetch<{ data: StatutoryReport }>(`/statutory/${report}?from=${from}&to=${to}`) });
  const result = data.data?.data;
  const chosen = reports.data?.data.find((item) => item.key === report);
  const total = result?.columns.findLastIndex((column) => column.type === "money") ?? -1;

  return (
    <section className="space-y-5" aria-label="Declarations and lists">
      <SectionHead title="Declarations and lists" description="For the tax office, the pension fund and the bank. They hold approved and paid payslips only." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field className="lg:col-span-2"><FieldLabel htmlFor="report-kind">List</FieldLabel><NativeSelect id="report-kind" value={report} onChange={(event) => setReport(event.target.value)}>{reports.data?.data.map((item) => <NativeSelectOption key={item.key} value={item.key}>{item.title}</NativeSelectOption>)}</NativeSelect></Field>
        <Field><FieldLabel htmlFor="report-from">From</FieldLabel><Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field><FieldLabel htmlFor="report-to">To</FieldLabel><Input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{chosen?.description}{result?.due_on ? <strong className="text-foreground"> Due by {result.due_on}.</strong> : null}</p>
        {canManage ? <div className="flex gap-2">{(["xlsx", "pdf", "csv"] as const).map((format) => <Button key={format} size="sm" variant="outline" disabled={!result?.rows.length} onClick={() => format === "pdf" ? setPrinting(true) : void payrollDownload(`/statutory/${report}/export?from=${from}&to=${to}&format=${format}`, `${report}.${format}`).catch((error: Error) => toast.error(error.message))}><Download aria-hidden="true" />{{ xlsx: "Excel", pdf: "PDF", csv: "CSV" }[format]}</Button>)}</div> : null}
      </div>
      {printing ? <PrintDocumentDialog kind="payroll_reports" path={`/payroll/statutory/${report}/export`} params={{ from, to, format: "pdf" }} filename={`${report}.pdf`} canSeal={canManage} onClose={() => setPrinting(false)} /> : null}
      {result?.drafts ? <p className="rounded-lg border border-destructive/40 p-3 text-sm">{result.drafts} payslips of this period are still drafts and are not in this list. Approve them first.</p> : null}
      {data.isError ? <p role="alert" className="text-sm text-destructive">{data.error.message}</p> : null}
      {valid ? <PayTable<Cell[]>
        loading={data.isLoading}
        rows={result?.rows ?? []}
        getKey={(row) => row.join("|")}
        empty="Nothing to list for this period."
        columns={(result?.columns ?? []).map((column, index) => ({ label: column.label, end: column.type === "money", render: (row) => (column.type === "money" ? money(row[index]) : row[index]) }))}
      /> : <p className="text-sm text-destructive">The end is before the start.</p>}
      {result?.rows.length && total >= 0 ? <p className="text-right text-sm">Total {result.columns[total].label.toLowerCase()}: <strong className="tabular-nums">{money(result.totals[total])} ETB</strong></p> : null}
    </section>
  );
}
