"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HandCoins, Plus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { payrollFetch } from "@/modules/payroll/api";
import type { Page, PayAssignment, PayComponent } from "@/modules/payroll/types";
import { FormDialog, PayTable, PeoplePicker, SectionHead, money, numberOf, payrollKey, textOf, today, usePayrollChange, usePayrollPeople } from "./payroll-ui";

const CATEGORIES = {
  earning: { transport: "Transport", housing: "Housing", position: "Position", hardship: "Hardship", per_diem: "Per diem", representation: "Representation", bonus: "Bonus", commission: "Commission", other: "Other" },
  deduction: { advance: "Salary advance", loan: "Loan", cost_sharing: "University cost sharing", court_order: "Court order", union: "Union fee", savings: "Savings or credit association", penalty: "Penalty", other: "Other" },
} as const;

const TAX_RULES = { taxable: "Taxed in full", exempt: "Free of tax", transport: "Transport, free up to the limit", share_of_basic: "Free up to a share of basic salary" };

const isLent = (component: PayComponent | undefined) => component !== undefined && ["advance", "loan"].includes(component.category);

function size(component: PayComponent, value: number | null) {
  const amount = value ?? component.default_value;
  if (amount === null) return "Set for each employee";
  return component.calculation === "fixed" ? `${money(amount)} ETB` : `${amount}% of ${component.calculation === "percent_basic" ? "basic" : "gross"}`;
}

export function PayItemsSection({ canManage }: { canManage: boolean }) {
  const [dialog, setDialog] = useState<"give" | "lend" | "new" | { component: PayComponent } | { assignment: PayAssignment } | null>(null);
  const components = useQuery({ queryKey: payrollKey("components"), queryFn: () => payrollFetch<{ data: PayComponent[] }>("/components") });
  const assignments = useQuery({ queryKey: payrollKey("assignments"), queryFn: () => payrollFetch<Page<PayAssignment>>("/assignments?per_page=200") });
  const change = usePayrollChange("Saved.");
  const items = components.data?.data ?? [];
  const close = () => setDialog(null);

  return (
    <section className="space-y-8" aria-label="Allowances, loans and deductions">
      <div className="space-y-4">
        <SectionHead title="Allowances, loans and deductions" description="What each employee gets or pays back every month. Payslips take these by themselves, and a loan stops when it is paid back.">
          {canManage ? <><Button onClick={() => setDialog("give")}><Plus aria-hidden="true" />Give an allowance or deduction</Button><Button variant="outline" onClick={() => setDialog("lend")}><HandCoins aria-hidden="true" />Loan or advance</Button></> : null}
        </SectionHead>
        {assignments.isError ? <p role="alert" className="text-sm text-destructive">{assignments.error.message}</p> : null}
        <PayTable
          loading={assignments.isLoading}
          rows={assignments.data?.data ?? []}
          getKey={(row) => row.id}
          empty="Nobody has an allowance, a loan or a deduction yet."
          columns={[
            { label: "Employee", render: (row) => <div><span className="font-medium">{row.employee?.primary_name}</span><span className="block text-xs text-muted-foreground">{row.employee?.employee_number}</span></div> },
            { label: "Item", render: (row) => row.component.name },
            { label: "Each month", end: true, render: (row) => size(row.component, row.value) },
            { label: "Paid back", end: true, render: (row) => (row.total_to_recover ? `${money(row.recovered)} of ${money(row.total_to_recover)}` : "") },
            { label: "From", render: (row) => `${row.starts_on}${row.ends_on ? ` to ${row.ends_on}` : ""}` },
            { label: "Status", render: (row) => <Badge variant={row.status === "active" ? "secondary" : "outline"}>{row.total_to_recover && (row.recovered ?? 0) >= row.total_to_recover ? "Paid back" : { active: "Active", paused: "Paused", stopped: "Stopped" }[row.status]}</Badge> },
          ]}
          actions={canManage ? (row) => <>
            <Button size="sm" variant="outline" onClick={() => setDialog({ assignment: row })}>Edit</Button>
            {row.status !== "stopped" ? <Button size="sm" variant="ghost" disabled={change.isPending} onClick={() => change.mutate({ path: `/assignments/${row.id}`, method: "PATCH", body: { status: row.status === "active" ? "paused" : "active" } })}>{row.status === "active" ? "Pause" : "Resume"}</Button> : null}
          </> : undefined}
        />
      </div>

      <div className="space-y-4">
        <SectionHead title="Kinds of pay items" description="The list your organization uses, and how tax treats each one.">{canManage ? <Button variant="outline" onClick={() => setDialog("new")}><Plus aria-hidden="true" />New kind</Button> : null}</SectionHead>
        <PayTable
          loading={components.isLoading}
          rows={items}
          getKey={(row) => row.id}
          empty="No pay items yet."
          columns={[
            { label: "Name", render: (row) => <span className="font-medium">{row.name}</span> },
            { label: "Kind", render: (row) => (row.kind === "earning" ? "Added to pay" : "Taken from pay") },
            { label: "Usual size", render: (row) => size(row, null) },
            { label: "Tax", render: (row) => (row.kind === "earning" ? `${TAX_RULES[row.tax_rule]}${row.tax_rule === "share_of_basic" ? ` (${row.exempt_percent}%)` : ""}` : "Taken after tax") },
            { label: "Employees", end: true, render: (row) => row.assignments_count ?? 0 },
            { label: "Status", render: (row) => <Badge variant={row.is_active ? "secondary" : "outline"}>{row.is_active ? "In use" : "Off"}</Badge> },
          ]}
          actions={canManage ? (row) => <>
            <Button size="sm" variant="outline" onClick={() => setDialog({ component: row })}>Edit</Button>
            <Button size="sm" variant="ghost" disabled={change.isPending} onClick={() => change.mutate({ path: `/components/${row.id}`, method: "PATCH", body: { is_active: !row.is_active } })}>{row.is_active ? "Switch off" : "Switch on"}</Button>
          </> : undefined}
        />
      </div>

      {dialog === "give" || dialog === "lend" ? <AssignmentForm items={items.filter((item) => item.is_active && isLent(item) === (dialog === "lend"))} lend={dialog === "lend"} onClose={close} /> : null}
      {dialog !== null && typeof dialog === "object" && "assignment" in dialog ? <AssignmentForm items={[dialog.assignment.component]} lend={isLent(dialog.assignment.component)} existing={dialog.assignment} onClose={close} /> : null}
      {dialog === "new" ? <ComponentForm onClose={close} /> : null}
      {dialog !== null && typeof dialog === "object" && "component" in dialog ? <ComponentForm existing={dialog.component} onClose={close} /> : null}
    </section>
  );
}

function AssignmentForm({ items, lend, existing, onClose }: { items: PayComponent[]; lend: boolean; existing?: PayAssignment; onClose: () => void }) {
  const people = usePayrollPeople();
  const [ids, setIds] = useState<number[]>([]);
  const [itemId, setItemId] = useState(String(existing?.component.id ?? items[0]?.id ?? ""));
  const [consent, setConsent] = useState(existing?.has_written_consent ?? false);
  const save = usePayrollChange("Saved.", onClose);
  const item = items.find((component) => String(component.id) === itemId);
  const unit = item?.calculation === "fixed" ? "Birr each month" : `% of ${item?.calculation === "percent_basic" ? "basic salary" : "gross pay"}`;
  const locked = Boolean(existing?.paid_out_on);

  return (
    <FormDialog title={existing ? `${existing.component.name}, ${existing.employee.primary_name}` : lend ? "Loan or salary advance" : "Allowance or deduction"} submit="Save" busy={save.isPending} onClose={onClose}
      onSubmit={(values) => {
        if (!existing && ids.length === 0) { toast.error("Choose at least one employee."); return; }
        const body = {
          value: numberOf(values, "value"), starts_on: textOf(values, "starts_on"), ends_on: textOf(values, "ends_on"), notes: textOf(values, "notes"),
          ...(item?.kind === "deduction" ? { has_written_consent: consent } : {}),
          ...(lend && !locked ? { total_to_recover: numberOf(values, "total"), paid_out_on: textOf(values, "paid_out_on") } : {}),
        };
        save.mutate(existing ? { path: `/assignments/${existing.id}`, method: "PATCH", body } : { path: "/assignments", body: { ...body, employee_ids: ids, payroll_component_id: Number(itemId) } });
      }}>
      {existing ? null : <>
        <Field><FieldLabel htmlFor="item-kind">{lend ? "Kind" : "What"}</FieldLabel><NativeSelect id="item-kind" value={itemId} onChange={(event) => setItemId(event.target.value)}>{items.map((component) => <NativeSelectOption key={component.id} value={component.id}>{component.name}{lend ? "" : component.kind === "earning" ? " (added)" : " (taken)"}</NativeSelectOption>)}</NativeSelect></Field>
        <Field><FieldLabel>Employees</FieldLabel><PeoplePicker people={people.data?.data ?? []} value={ids} onChange={setIds} /></Field>
      </>}
      {lend && !locked ? <div className="grid gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="item-total">Amount lent in all (ETB)</FieldLabel><Input id="item-total" name="total" type="number" min="0.01" step="0.01" required defaultValue={existing?.total_to_recover ?? ""} inputMode="decimal" /></Field>
        <Field><FieldLabel htmlFor="item-paid">Given on</FieldLabel><Input id="item-paid" name="paid_out_on" type="date" max={today()} defaultValue={existing?.paid_out_on ?? today()} /><FieldDescription>Goes into the books as paid from the bank. Leave empty for a loan from before Hive.</FieldDescription></Field>
      </div> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field><FieldLabel htmlFor="item-value">{lend ? "Pay back each month" : unit}</FieldLabel><Input id="item-value" name="value" type="number" min="0.01" step="0.01" required={!item?.default_value} placeholder={item?.default_value ? String(item.default_value) : undefined} defaultValue={existing?.value ?? ""} inputMode="decimal" key={itemId} /></Field>
        <Field><FieldLabel htmlFor="item-from">From</FieldLabel><Input id="item-from" name="starts_on" type="date" required defaultValue={existing?.starts_on ?? today()} /></Field>
        <Field><FieldLabel htmlFor="item-to">Until</FieldLabel><Input id="item-to" name="ends_on" type="date" defaultValue={existing?.ends_on ?? ""} /></Field>
      </div>
      {item?.kind === "deduction" && !["cost_sharing", "court_order"].includes(item.category) ? (
        <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5" checked={consent} onCheckedChange={(ticked) => setConsent(ticked === true)} /><span>The employee agreed in writing.<span className="block text-muted-foreground">Without this, no more than a third of the wage is taken in a month.</span></span></label>
      ) : null}
      <Field><FieldLabel htmlFor="item-notes">Note</FieldLabel><Input id="item-notes" name="notes" maxLength={500} defaultValue={existing?.notes ?? ""} /></Field>
    </FormDialog>
  );
}

function ComponentForm({ existing, onClose }: { existing?: PayComponent; onClose: () => void }) {
  const [kind, setKind] = useState<PayComponent["kind"]>(existing?.kind ?? "earning");
  const [calculation, setCalculation] = useState<string>(existing?.calculation ?? "fixed");
  const [taxRule, setTaxRule] = useState<string>(existing?.tax_rule ?? "taxable");
  const [pensionable, setPensionable] = useState(existing?.is_pensionable ?? false);
  const [prorated, setProrated] = useState(existing?.is_prorated ?? true);
  const save = usePayrollChange("Saved.", onClose);
  return (
    <FormDialog title={existing ? existing.name : "New kind of pay item"} submit="Save" busy={save.isPending} onClose={onClose}
      onSubmit={(values) => {
        const body = {
          name: textOf(values, "name"), calculation, default_value: numberOf(values, "default_value"),
          ...(kind === "earning" ? { tax_rule: taxRule, exempt_percent: taxRule === "share_of_basic" ? numberOf(values, "exempt_percent") : null, is_pensionable: pensionable, is_prorated: prorated } : {}),
        };
        save.mutate(existing ? { path: `/components/${existing.id}`, method: "PATCH", body } : { path: "/components", body: { ...body, kind, category: textOf(values, "category") } });
      }}>
      <Field><FieldLabel htmlFor="kind-name">Name</FieldLabel><Input id="kind-name" name="name" required maxLength={160} defaultValue={existing?.name} /></Field>
      {existing ? null : <div className="grid gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="kind-kind">This is</FieldLabel><NativeSelect id="kind-kind" value={kind} onChange={(event) => { setKind(event.target.value as PayComponent["kind"]); setCalculation("fixed"); }}><NativeSelectOption value="earning">Added to pay</NativeSelectOption><NativeSelectOption value="deduction">Taken from pay</NativeSelectOption></NativeSelect></Field>
        <Field><FieldLabel htmlFor="kind-category">Type</FieldLabel><NativeSelect id="kind-category" name="category" key={kind} defaultValue="other">{Object.entries(CATEGORIES[kind]).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
      </div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="kind-calculation">Worked out as</FieldLabel><NativeSelect id="kind-calculation" value={calculation} onChange={(event) => setCalculation(event.target.value)}><NativeSelectOption value="fixed">A fixed amount</NativeSelectOption><NativeSelectOption value="percent_basic">% of basic salary</NativeSelectOption>{kind === "deduction" ? <NativeSelectOption value="percent_gross">% of gross pay</NativeSelectOption> : null}</NativeSelect></Field>
        <Field><FieldLabel htmlFor="kind-value">Usual size</FieldLabel><Input id="kind-value" name="default_value" type="number" min="0" step="0.01" defaultValue={existing?.default_value ?? ""} inputMode="decimal" /><FieldDescription>Can be changed for each employee.</FieldDescription></Field>
      </div>
      {kind === "earning" ? <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field><FieldLabel htmlFor="kind-tax">Tax</FieldLabel><NativeSelect id="kind-tax" value={taxRule} onChange={(event) => setTaxRule(event.target.value)}>{Object.entries(TAX_RULES).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
          {taxRule === "share_of_basic" ? <Field><FieldLabel htmlFor="kind-exempt">Free up to (% of basic)</FieldLabel><Input id="kind-exempt" name="exempt_percent" type="number" min="1" max="100" step="0.01" required defaultValue={existing?.exempt_percent ?? ""} /></Field> : null}
        </div>
        <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5" checked={prorated} onCheckedChange={(ticked) => setProrated(ticked === true)} /><span>Pay only for the days worked</span></label>
        <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5" checked={pensionable} onCheckedChange={(ticked) => setPensionable(ticked === true)} /><span>Count it for the pension</span></label>
      </> : null}
    </FormDialog>
  );
}
