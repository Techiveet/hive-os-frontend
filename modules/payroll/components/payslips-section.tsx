"use client";

import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import type { DocumentKind } from "@/modules/shared/documents/rules";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Download, Gift, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { payrollDownload, payrollFetch } from "@/modules/payroll/api";
import type { Page, PayMonth, Payslip } from "@/modules/payroll/types";
import { Busy, FormDialog, PayTable, PeoplePicker, SectionHead, money, numberOf, payrollKey, textOf, usePayrollChange, usePayrollPeople } from "./payroll-ui";

type RunResult = { count: number; skipped: { name: string; reason: string }[]; warnings?: { name: string; message: string }[] };

const REASONS: Record<string, string> = { no_salary: "no basic salary in the profile", not_employed: "not employed in this period", already_paid: "already has this payment" };
const TYPES: Record<string, string> = { bonus: "Bonus", final: "Final payment", adjustment: "Correction", reversal: "Reversal" };

const sum = (payslips: Payslip[], pick: (payslip: Payslip) => number) => payslips.reduce((total, payslip) => total + pick(payslip), 0);

export function PayslipsSection({ months, canManage }: { months: PayMonth[]; canManage: boolean }) {
  const [start, setStart] = useState(() => months.find((month) => month.is_current)?.starts_on ?? months.at(-1)?.starts_on ?? "");
  const [open, setOpen] = useState<"single" | "bonus" | null>(null);
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const month = months.find((item) => item.starts_on === start) ?? months[0];

  const list = useQuery({
    queryKey: payrollKey("payslips", month.starts_on, month.ends_on),
    queryFn: () => payrollFetch<Page<Payslip>>(`/payslips?per_page=500&from=${month.starts_on}&to=${month.ends_on}`),
  });
  const payslips = list.data?.data ?? [];
  const report = (result: RunResult) => {
    if (result.skipped.length) toast.warning(`No payslip for ${result.skipped.map((person) => `${person.name} (${REASONS[person.reason] ?? person.reason})`).join(", ")}.`, { duration: 15000 });
    if (result.warnings?.length) toast.warning(result.warnings.slice(0, 4).map((item) => `${item.name}: ${item.message}`).join("\n"), { duration: 15000 });
  };
  const run = usePayrollChange<RunResult>((result) => `${result.count} payslips for ${month.name}.`, report);
  const many = usePayrollChange<{ count: number }>((result) => `${result.count} payslips updated.`);
  const change = usePayrollChange<{ data: Payslip }>("Payslip updated.", (result) => setViewing((now) => (now ? result.data : null)));
  const idsOf = (status: Payslip["status"]) => payslips.filter((payslip) => payslip.status === status).map((payslip) => payslip.id);
  const drafts = idsOf("draft");
  const approved = idsOf("approved");

  const [printing, setPrinting] = useState<{ kind: DocumentKind; path: string; filename: string; sealNote?: string } | null>(null);
  const download = (path: string, name: string) => payrollDownload(path, name).catch((error: Error) => toast.error(error.message));

  return (
    <section className="space-y-5" aria-label="Payslips">
      <SectionHead title="Payslips" description="Salary, allowances, attendance, tax, pension and deductions are worked out for each employee. Check the drafts, approve them, then pay.">
        <NativeSelect aria-label="Pay month" value={month.starts_on} onChange={(event) => setStart(event.target.value)}>
          {months.map((item) => <NativeSelectOption key={item.starts_on} value={item.starts_on}>{item.name}</NativeSelectOption>)}
        </NativeSelect>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" disabled={payslips.length === 0}><Download aria-hidden="true" />Payroll sheet<ChevronDown aria-hidden="true" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {(["xlsx", "pdf", "csv"] as const).map((format) => <DropdownMenuItem key={format} onSelect={() => format === "pdf" ? setPrinting({ kind: "payroll_reports", path: `/payroll/payslips/export?format=pdf&pay_period_start=${month.starts_on}&pay_period_end=${month.ends_on}`, filename: "payroll-sheet.pdf", sealNote: drafts.length ? "Approve every payslip on the sheet before stamping it." : undefined }) : void download(`/payslips/export?format=${format}&pay_period_start=${month.starts_on}&pay_period_end=${month.ends_on}`, `payroll-sheet.${format}`)}>{{ xlsx: "Excel", pdf: "PDF", csv: "CSV" }[format]}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </SectionHead>

      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={run.isPending} onClick={() => run.mutate({ path: "/payslips/batch", body: { pay_period_start: month.starts_on, pay_period_end: month.ends_on, recalculate: drafts.length > 0 } })}>
            <Busy busy={run.isPending}>{run.isPending ? null : <RefreshCw aria-hidden="true" />}{drafts.length ? "Work out the drafts again" : `Make payslips for ${month.name}`}</Busy>
          </Button>
          {drafts.length ? <Button variant="outline" disabled={many.isPending} onClick={() => many.mutate({ path: "/payslips/status", method: "PATCH", body: { status: "approved", ids: drafts } })}>Approve {drafts.length} drafts</Button> : null}
          {approved.length ? <Button variant="outline" disabled={many.isPending} onClick={() => many.mutate({ path: "/payslips/status", method: "PATCH", body: { status: "paid", ids: approved } })}>Mark {approved.length} as paid</Button> : null}
          <Button variant="ghost" onClick={() => setOpen("single")}><Plus aria-hidden="true" />One payslip</Button>
          <Button variant="ghost" onClick={() => setOpen("bonus")}><Gift aria-hidden="true" />Bonus</Button>
        </div>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border p-4 lg:grid-cols-5">
        {[
          ["Gross pay", sum(payslips, (item) => Number(item.gross_salary))],
          ["Income tax", sum(payslips, (item) => Number(item.income_tax))],
          ["Pension, both shares", sum(payslips, (item) => Number(item.employee_pension) + Number(item.employer_pension))],
          ["Other deductions", sum(payslips, (item) => Number(item.other_deductions))],
          ["Net to pay", sum(payslips, (item) => Number(item.net_salary))],
        ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{money(value)}</dd></div>)}
      </dl>

      {list.isError ? <p role="alert" className="text-sm text-destructive">{list.error.message}</p> : null}
      <PayTable
        loading={list.isLoading}
        rows={payslips}
        getKey={(row) => row.id}
        empty={`No payslips for ${month.name} yet.`}
        columns={[
          { label: "Employee", render: (row) => <div><span className="font-medium">{row.employee?.primary_name}</span><span className="block text-xs text-muted-foreground">{row.payslip_number}{TYPES[row.payroll_type] ? `, ${TYPES[row.payroll_type]}` : ""}</span></div> },
          { label: "Basic", end: true, render: (row) => money(row.basic_salary) },
          { label: "Gross", end: true, render: (row) => money(row.gross_salary) },
          { label: "Tax", end: true, render: (row) => money(row.income_tax) },
          { label: "Pension", end: true, render: (row) => money(row.employee_pension) },
          { label: "Other deductions", end: true, render: (row) => money(row.other_deductions) },
          { label: "Net", end: true, render: (row) => <strong>{money(row.net_salary)}</strong> },
          { label: "Status", render: (row) => <span className="inline-flex flex-wrap gap-1"><StatusBadge status={row.status} />{row.calculation?.warnings?.length ? <Badge variant="destructive">Check</Badge> : null}</span> },
        ]}
        actions={(row) => <Button size="sm" variant="outline" onClick={() => setViewing(row)}>Open</Button>}
      />

      {open === "single" ? <SinglePayslip month={month} onClose={() => setOpen(null)} /> : null}
      {open === "bonus" ? <BonusRun month={month} onClose={() => setOpen(null)} onDone={report} /> : null}
      {printing ? <PrintDocumentDialog {...printing} canSeal={canManage} onClose={() => setPrinting(null)} /> : null}
      {viewing ? (
        <Dialog open onOpenChange={(isOpen) => { if (!isOpen) setViewing(null); }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>{viewing.employee?.primary_name}</DialogTitle><DialogDescription>{viewing.payslip_number}, {viewing.pay_period_start} to {viewing.pay_period_end}</DialogDescription></DialogHeader>
            <PayslipLines payslip={viewing} />
            {viewing.calculation?.warnings?.length ? <ul className="space-y-1 rounded-lg border border-destructive/40 p-3 text-sm">{viewing.calculation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
            <DialogFooter className="flex-wrap">
              <Button variant="outline" onClick={() => setPrinting({ kind: "payslips", path: `/payroll/payslips/${viewing.id}/pdf`, filename: `${viewing.payslip_number}.pdf`, sealNote: ["approved", "paid"].includes(viewing.status) ? undefined : "Approve the payslip before stamping it." })}><Download aria-hidden="true" />PDF</Button>
              {canManage && viewing.status === "approved" ? <Button variant="outline" disabled={change.isPending} onClick={() => change.mutate({ path: `/payslips/${viewing.id}/status`, method: "PATCH", body: { status: "draft" } })}>Return to draft</Button> : null}
              {canManage && viewing.status === "draft" ? <Button disabled={change.isPending} onClick={() => change.mutate({ path: `/payslips/${viewing.id}/status`, method: "PATCH", body: { status: "approved" } })}>Approve</Button> : null}
              {canManage && viewing.status === "approved" ? <Button disabled={change.isPending} onClick={() => change.mutate({ path: `/payslips/${viewing.id}/status`, method: "PATCH", body: { status: "paid" } })}>Mark as paid</Button> : null}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}

export function StatusBadge({ status }: { status: Payslip["status"] }) {
  return <Badge variant={status === "paid" ? "default" : status === "approved" ? "secondary" : "outline"}>{{ draft: "Draft", approved: "Approved", paid: "Paid" }[status]}</Badge>;
}

export function PayslipLines({ payslip }: { payslip: Payslip }) {
  // Payslips from before the lines were kept still have their totals.
  const lines = payslip.lines?.length ? payslip.lines : ([
    ["earning", "Basic salary", payslip.basic_salary], ["earning", "Transport allowance", payslip.transport_allowance], ["earning", "Other allowances", payslip.other_allowances], ["earning", "Overtime", payslip.overtime_amount],
    ["deduction", "Income tax", payslip.income_tax], ["deduction", "Pension", payslip.employee_pension], ["deduction", "Other deductions", payslip.other_deductions], ["employer", "Employer pension", payslip.employer_pension],
  ] as const).filter((line) => Number(line[2]) !== 0).map(([kind, label, amount], id) => ({ id, kind, label, amount: Number(amount), quantity: null, exempt_amount: 0, category: "" }));
  const group = (kind: string, title: string) => {
    const rows = lines.filter((line) => line.kind === kind);
    return rows.length === 0 ? null : (
      <div>
        <h3 className="mb-1 text-sm font-semibold">{title}</h3>
        <ul>{rows.map((line) => (
          <li key={line.id} className="flex justify-between gap-4 border-b py-1.5 text-sm">
            <span>{line.label}{line.quantity ? <span className="text-muted-foreground">, {line.quantity} hours</span> : null}{line.exempt_amount > 0 ? <span className="block text-xs text-muted-foreground">{money(line.exempt_amount)} free of tax</span> : null}</span>
            <span className="tabular-nums">{money(line.amount)}</span>
          </li>
        ))}</ul>
      </div>
    );
  };
  return (
    <div className="space-y-4">
      {group("earning", "Earnings")}
      {group("deduction", "Deductions")}
      <div className="flex justify-between border-y-2 border-foreground py-2 font-semibold"><span>Net pay</span><span className="tabular-nums">{money(payslip.net_salary)} ETB</span></div>
      {group("employer", "Paid by the employer on top")}
    </div>
  );
}

function SinglePayslip({ month, onClose }: { month: PayMonth; onClose: () => void }) {
  const people = usePayrollPeople();
  const save = usePayrollChange("Payslip worked out.", onClose);
  return (
    <FormDialog title="One payslip" description="For someone who is paid apart, by the week, or with overtime entered by hand. Allowances and loans of the employee are added by themselves." submit="Work out payslip" busy={save.isPending} onClose={onClose}
      onSubmit={(values) => save.mutate({ path: "/payslips", body: {
        employee_id: numberOf(values, "employee_id"), pay_period_start: textOf(values, "from"), pay_period_end: textOf(values, "to"),
        overtime_hours: { day: numberOf(values, "day"), night: numberOf(values, "night"), rest_day: numberOf(values, "rest_day"), holiday: numberOf(values, "holiday") },
        other_deductions: numberOf(values, "other_deductions"), notes: textOf(values, "notes"),
      } })}>
      <Field><FieldLabel htmlFor="slip-employee">Employee</FieldLabel>
        <NativeSelect id="slip-employee" name="employee_id" required defaultValue=""><NativeSelectOption value="" disabled>Choose an employee</NativeSelectOption>{people.data?.data.map((person) => <NativeSelectOption key={person.employee_id} value={person.employee_id}>{person.name} ({person.number})</NativeSelectOption>)}</NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="slip-from">From</FieldLabel><Input id="slip-from" name="from" type="date" required defaultValue={month.starts_on} /></Field>
        <Field><FieldLabel htmlFor="slip-to">To</FieldLabel><Input id="slip-to" name="to" type="date" required defaultValue={month.ends_on} /></Field>
      </div>
      <fieldset className="space-y-3"><legend className="text-sm font-medium">Overtime hours</legend>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[["day", "Day, 1.5x"], ["night", "Night, 1.75x"], ["rest_day", "Rest day, 2x"], ["holiday", "Holiday, 2.5x"]].map(([name, label]) => <Field key={name}><FieldLabel htmlFor={`slip-${name}`}>{label}</FieldLabel><Input id={`slip-${name}`} name={name} type="number" min="0" step="0.25" inputMode="decimal" /></Field>)}
        </div>
      </fieldset>
      <Field><FieldLabel htmlFor="slip-deduction">Other deductions this time (ETB)</FieldLabel><Input id="slip-deduction" name="other_deductions" type="number" min="0" step="0.01" inputMode="decimal" /></Field>
      <Field><FieldLabel htmlFor="slip-notes">Note on the payslip</FieldLabel><Input id="slip-notes" name="notes" maxLength={500} /></Field>
    </FormDialog>
  );
}

function BonusRun({ month, onClose, onDone }: { month: PayMonth; onClose: () => void; onDone: (result: RunResult) => void }) {
  const people = usePayrollPeople();
  const [ids, setIds] = useState<number[]>([]);
  const [way, setWay] = useState("percent_of_salary");
  const save = usePayrollChange<RunResult>((result) => `${result.count} bonus payslips made.`, (result) => { onDone(result); onClose(); });
  return (
    <FormDialog title="Pay a bonus" description="A holiday bonus, a thirteenth month or a commission. It is taxed together with the salary of the same month." submit="Make bonus payslips" busy={save.isPending} onClose={onClose}
      onSubmit={(values) => { if (ids.length === 0) { toast.error("Choose at least one employee."); return; } save.mutate({ path: "/payslips/bonus", body: { label: textOf(values, "label"), pay_date: textOf(values, "pay_date"), [way]: numberOf(values, "size"), employee_ids: ids } }); }}>
      <Field><FieldLabel htmlFor="bonus-label">Name on the payslip</FieldLabel><Input id="bonus-label" name="label" required maxLength={160} placeholder="Holiday bonus" /></Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field><FieldLabel htmlFor="bonus-way">Size</FieldLabel><NativeSelect id="bonus-way" value={way} onChange={(event) => setWay(event.target.value)}><NativeSelectOption value="percent_of_salary">% of basic salary</NativeSelectOption><NativeSelectOption value="amount">Same amount for each</NativeSelectOption></NativeSelect></Field>
        <Field><FieldLabel htmlFor="bonus-size">{way === "amount" ? "Birr" : "Percent"}</FieldLabel><Input id="bonus-size" name="size" type="number" min="0.01" step="0.01" required inputMode="decimal" /></Field>
        <Field><FieldLabel htmlFor="bonus-date">Pay date</FieldLabel><Input id="bonus-date" name="pay_date" type="date" required defaultValue={month.ends_on} /></Field>
      </div>
      <Field><FieldLabel>Employees</FieldLabel><PeoplePicker people={people.data?.data ?? []} value={ids} onChange={setIds} /><FieldDescription>People with no basic salary are left out.</FieldDescription></Field>
    </FormDialog>
  );
}
