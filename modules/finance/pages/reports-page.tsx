"use client";

import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { useMemo, useState } from "react";
import { FileSpreadsheet, Printer } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import api from "@/modules/shared/api/http";
import { financeApi } from "@/modules/finance/api";
import { BusyLabel, FinanceError, FinanceLoading, FinanceShell, FinanceTable, FinanceTableSkeleton, MetricCard } from "@/modules/finance/pages/components/finance-shell";

export default function FinanceReportsPage() {
  const [report, setReport] = useState("trial_balance");
  const [chosenFrom, setFrom] = useState<string | null>(null);
  const year = useQuery({ queryKey: ["finance", "year"], queryFn: financeApi.year });
  // Reports open on the workspace's own fiscal year.
  const from = chosenFrom ?? year.data?.fiscal_year.from ?? "";
  const [to, setTo] = useState(new Date().toLocaleDateString("en-CA"));
  const [accountId, setAccountId] = useState("");
  const [contactId, setContactId] = useState("");
  const [budgetId, setBudgetId] = useState("");
  const [sourceModule, setSourceModule] = useState("");
  const [compare, setCompare] = useState("");
  const [downloadingFormat, setDownloadingFormat] = useState<"xlsx" | "csv" | null>(null);
  const [printing, setPrinting] = useState(false);
  const { hasAnyPermission } = usePermissions(); const canExport = hasAnyPermission(["manage_finance", "export_finance_reports"]);
  const reportCatalog = useQuery({ queryKey: ["finance", "reports"], queryFn: () => financeApi.reports() });
  const accounts = useQuery({ queryKey: ["finance", "report-accounts"], queryFn: () => financeApi.accounts({ active: true, per_page: 200 }) });
  const contacts = useQuery({ queryKey: ["finance", "report-contacts"], queryFn: () => financeApi.contacts({ active: true, per_page: 200 }) });
  const budgets = useQuery({ queryKey: ["finance", "report-budgets"], queryFn: () => financeApi.budgets({ per_page: 200 }) });
  const reportOptions = reportCatalog.data?.reports ?? [];
  const chosen = reportOptions.find((item) => item.slug === report);
  const can = (filter: string) => chosen?.filters?.includes(filter) ?? false;
  const reportParams = {
    from: from || undefined,
    to,
    account_id: can("account") && accountId ? Number(accountId) : undefined,
    contact_id: can("contact") && contactId ? Number(contactId) : undefined,
    budget_id: can("budget") && budgetId ? Number(budgetId) : undefined,
    source_module: can("source_module") && sourceModule ? sourceModule : undefined,
    compare: can("compare") && compare ? compare : undefined,
  };
  const query = useQuery({
    queryKey: ["finance", "report", report, reportParams],
    queryFn: () => financeApi.report(report, reportParams),
    enabled: reportCatalog.isSuccess && !year.isPending,
  });
  const groups = [...new Set(reportOptions.map((item) => item.group ?? "Reports"))];
  const reportLabel = chosen?.name ?? formatValue(report);
  const accountOptions = accounts.data?.data ?? [];
  const contactOptions = contacts.data?.data ?? [];
  const budgetOptions = budgets.data?.data ?? [];
  const columns = useMemo(() => {
    const rows = query.data?.rows ?? [];
    return Object.keys(rows[0] ?? {}).filter((key) => !HIDDEN.has(key)).map((key) => {
      const numeric = rows.some((row) => typeof row[key] === "number") && rows.every((row) => row[key] === null || typeof row[key] === "number");
      return { key, label: headline(key), align: numeric ? ("right" as const) : ("left" as const), render: (row: Record<string, unknown>) => <span className={STRONG.has(String(row.row_type)) ? "font-semibold" : undefined}>{formatValue(row[key], numeric)}</span> };
    });
  }, [query.data]);
  async function download(format: "xlsx" | "csv") {
    setDownloadingFormat(format);
    try {
      const response = await api.get(`/finance/reports/${report}/export/${format}`, { params: reportParams, responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = `${report}.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(`The ${format.toUpperCase()} report could not be downloaded.`);
    } finally {
      setDownloadingFormat(null);
    }
  }
  return <FinanceShell title="Financial reports" description="Statements, books, customer and supplier balances, budgets and tax lists, straight from the entries you posted." actions={canExport ? <><Button variant="outline" disabled={downloadingFormat !== null} onClick={() => download("xlsx")}>{downloadingFormat === "xlsx" ? <BusyLabel busy={true}>Exporting Excel</BusyLabel> : <><FileSpreadsheet data-icon="inline-start" aria-hidden="true" />Export Excel</>}</Button><Button variant="outline" disabled={downloadingFormat !== null} onClick={() => download("csv")}>{downloadingFormat === "csv" ? <BusyLabel busy={true}>Exporting CSV</BusyLabel> : <><FileSpreadsheet data-icon="inline-start" aria-hidden="true" />Export CSV</>}</Button><Button disabled={downloadingFormat !== null} onClick={() => setPrinting(true)}><Printer data-icon="inline-start" aria-hidden="true" />Export PDF</Button></> : undefined}>
    <Card><CardHeader><CardTitle><h2 className="text-base font-semibold">Report criteria</h2></CardTitle><CardDescription>Only posted journals affect statements. Draft activity stays outside financial reporting.</CardDescription></CardHeader><CardContent><FieldGroup><div className="grid gap-4 md:grid-cols-3"><Field><FieldLabel htmlFor="finance-report">Report (required)</FieldLabel><NativeSelect id="finance-report" value={report} onChange={(event) => setReport(event.target.value)}>{groups.map((group) => <optgroup key={group} label={group}>{reportOptions.filter((item) => (item.group ?? "Reports") === group).map((item) => <NativeSelectOption key={item.slug} value={item.slug}>{item.name}</NativeSelectOption>)}</optgroup>)}</NativeSelect></Field><Field><FieldLabel htmlFor="report-from">From date</FieldLabel><Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field><Field><FieldLabel htmlFor="report-to">To date</FieldLabel><Input id="report-to" type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></Field></div>
    {chosen?.filters?.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {can("compare") ? <Field><FieldLabel htmlFor="report-compare">Compare with</FieldLabel><NativeSelect id="report-compare" value={compare} onChange={(event) => setCompare(event.target.value)}><NativeSelectOption value="">Nothing</NativeSelectOption><NativeSelectOption value="previous_period">The period before</NativeSelectOption><NativeSelectOption value="previous_year">The same time last year</NativeSelectOption></NativeSelect></Field> : null}
      {can("account") ? <Field><FieldLabel htmlFor="report-account">Account</FieldLabel><NativeSelect id="report-account" value={accountId} onChange={(event) => setAccountId(event.target.value)}><NativeSelectOption value="">All accounts</NativeSelectOption>{accountOptions.map((account) => <NativeSelectOption key={account.id} value={String(account.id)}>{account.code} · {account.name}</NativeSelectOption>)}</NativeSelect></Field> : null}
      {can("contact") ? <Field><FieldLabel htmlFor="report-contact">Customer or supplier</FieldLabel><NativeSelect id="report-contact" value={contactId} onChange={(event) => setContactId(event.target.value)}><NativeSelectOption value="">Everyone</NativeSelectOption>{contactOptions.map((contact) => <NativeSelectOption key={contact.id} value={String(contact.id)}>{contact.code} · {contact.name}</NativeSelectOption>)}</NativeSelect></Field> : null}
      {can("budget") ? <Field><FieldLabel htmlFor="report-budget">Budget</FieldLabel><NativeSelect id="report-budget" value={budgetId} onChange={(event) => setBudgetId(event.target.value)}><NativeSelectOption value="">Newest budget</NativeSelectOption>{budgetOptions.map((budget) => <NativeSelectOption key={budget.id} value={String(budget.id)}>{budget.name}</NativeSelectOption>)}</NativeSelect></Field> : null}
      {can("source_module") ? <Field><FieldLabel htmlFor="report-source-module">Source module</FieldLabel><Input id="report-source-module" value={sourceModule} onChange={(event) => setSourceModule(event.target.value)} placeholder="finance, payroll, hospitality" /></Field> : null}
    </div> : null}</FieldGroup></CardContent></Card>
    {query.isPending ? (
      <>
        <FinanceLoading cards={4} />
        <FinanceTableSkeleton rows={8} cols={6} />
      </>
    ) : query.isError ? (
      <FinanceError error={query.error} title="Report could not be generated" />
    ) : (
      <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(query.data.totals).filter(([, value]) => typeof value === "number").slice(0, 8).map(([key, value]) => <MetricCard key={key} title={headline(key)} value={formatValue(value, true)} description={from ? `${from} to ${to}` : `Up to ${to}`} />)}</div>
        <Card><CardHeader><CardTitle><h2 className="text-base font-semibold">{reportLabel}</h2></CardTitle><CardDescription>Generated {new Date(query.data.generated_at).toLocaleString()}.</CardDescription></CardHeader><CardContent>{columns.length ? <FinanceTable<Record<string, unknown>> caption={`${reportLabel} rows for the selected reporting period.`} rows={query.data.rows.map((row, index) => ({ ...row, __row: index }))} getKey={(row) => String(row.__row)} columns={columns} /> : <p className="text-sm text-muted-foreground">No report rows matched this period.</p>}</CardContent></Card>
      </>
    )}
    {printing ? <PrintDocumentDialog kind="finance_reports" path={`/finance/reports/${report}/export/pdf`} params={reportParams} filename={`${report}.pdf`} canSeal={hasAnyPermission(["manage_finance"])} onClose={() => setPrinting(false)} /> : null}
  </FinanceShell>;
}

const HIDDEN = new Set(["row_type", "account_id", "document_id", "budget_record"]);
const STRONG = new Set(["total", "grand_total", "opening"]);

function headline(key: string) {
  const words = key.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatValue(value: unknown, money = false) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return new Intl.NumberFormat("en-ET", { minimumFractionDigits: money ? 2 : 0, maximumFractionDigits: 2 }).format(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value).replaceAll("_", " ");
}
