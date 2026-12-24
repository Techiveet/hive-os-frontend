"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { PayrollProfile, PayrollSettings } from "@/modules/payroll/types";
import { Busy, FormDialog, PayTable, SectionHead, money, numberOf, textOf, usePayrollChange, usePayrollPeople } from "./payroll-ui";

const SCHEMES: Record<string, string> = { auto: "By nationality", private: "Private employees, 7% and 11%", public: "Public servants, 7% and 11%", military: "Military and police, 7% and 25%", none: "Not covered" };
const METHODS: Record<string, string> = { bank: "Bank", cash: "Cash", mobile_money: "Mobile money" };

export function PayrollSettingsSection({ values, canManage }: { values: PayrollSettings; canManage: boolean }) {
  const people = usePayrollPeople();
  const [editing, setEditing] = useState<PayrollProfile | null>(null);
  const save = usePayrollChange("Payroll settings saved.");
  const saveProfile = usePayrollChange("Saved.", () => setEditing(null));
  const number = (name: keyof PayrollSettings, label: string, help: string, max: number) => (
    <Field><FieldLabel htmlFor={`setting-${name}`}>{label}</FieldLabel><Input id={`setting-${name}`} name={name} type="number" min="0" max={max} step="0.01" required disabled={!canManage} defaultValue={values[name] ?? ""} /><FieldDescription>{help}</FieldDescription></Field>
  );
  const choice = (name: keyof PayrollSettings, label: string, help: string, options: [string | number, string][]) => (
    <Field><FieldLabel htmlFor={`setting-${name}`}>{label}</FieldLabel><NativeSelect id={`setting-${name}`} name={name} disabled={!canManage} defaultValue={String(values[name])}>{options.map(([value, text]) => <NativeSelectOption key={value} value={value}>{text}</NativeSelectOption>)}</NativeSelect><FieldDescription>{help}</FieldDescription></Field>
  );

  return (
    <section className="space-y-8" aria-label="Payroll settings">
      <form className="space-y-5" key={JSON.stringify(values)} onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save.mutate({ path: "/settings", method: "PUT", body: {
          pay_calendar: textOf(form, "pay_calendar"), weekly_hours: numberOf(form, "weekly_hours"), transport_exempt_amount: numberOf(form, "transport_exempt_amount"),
          transport_exempt_percent: numberOf(form, "transport_exempt_percent"), deduction_limit_percent: numberOf(form, "deduction_limit_percent"), severance_days_in_month: numberOf(form, "severance_days_in_month"),
          leave_days_in_month: numberOf(form, "leave_days_in_month"), final_pay_tax: textOf(form, "final_pay_tax"), employer_pension_number: textOf(form, "employer_pension_number"),
        } });
      }}>
        <SectionHead title="Payroll settings" description="The starting values follow Ethiopian law. Ask your accountant before changing a tax value." />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {choice("pay_calendar", "Pay months", "The months payslips cover.", [["gregorian", "Gregorian months"], ["ethiopian", "Ethiopian months"]])}
          {number("weekly_hours", "Working hours in a week", "Sets the hourly rate for overtime and absence.", 48)}
          <Field><FieldLabel htmlFor="setting-pension-number">Pension registration number</FieldLabel><Input id="setting-pension-number" name="employer_pension_number" maxLength={60} disabled={!canManage} defaultValue={values.employer_pension_number ?? ""} /><FieldDescription>Printed on the pension declaration.</FieldDescription></Field>
          {number("transport_exempt_amount", "Transport free of tax (ETB)", "The smaller of this and the share beside it is used.", 100000)}
          {number("transport_exempt_percent", "Transport free of tax (% of basic)", "The share of the basic salary.", 100)}
          {number("deduction_limit_percent", "Most to deduct without consent (%)", "The labour law allows a third of the wage.", 100)}
          {choice("severance_days_in_month", "Severance: one day's wage", "The monthly salary divided by this.", [[30, "Salary ÷ 30"], [26, "Salary ÷ 26"]])}
          {choice("leave_days_in_month", "Unused leave: one day's wage", "The monthly salary divided by this.", [[26, "Salary ÷ 26"], [22, "Salary ÷ 22"], [30, "Salary ÷ 30"]])}
          {choice("final_pay_tax", "Tax on leaving pay", "How severance and notice pay are taxed.", [["final_month", "With the salary of the last month"], ["spread", "As monthly salaries"]])}
        </div>
        {canManage ? <Button type="submit" disabled={save.isPending}><Busy busy={save.isPending}>Save settings</Busy></Button> : null}
      </form>

      <div className="space-y-4">
        <SectionHead title="Each employee" description="Pension and how the salary is paid. Ethiopian nationals are covered by a pension; foreign staff are not." />
        <PayTable
          loading={people.isLoading}
          rows={people.data?.data ?? []}
          getKey={(row) => row.employee_id}
          empty="No employees yet."
          columns={[
            { label: "Employee", render: (row) => <div><span className="font-medium">{row.name}</span><span className="block text-xs text-muted-foreground">{row.number}</span></div> },
            { label: "Basic salary", end: true, render: (row) => (row.salary > 0 ? money(row.salary) : <span className="text-destructive">Missing</span>) },
            { label: "Pension", render: (row) => (row.pension_applied.key === "none" ? "Not covered" : `${row.pension_applied.employee}% and ${row.pension_applied.employer}%`) },
            { label: "Pension number", render: (row) => row.pension_number ?? <span className="text-muted-foreground">Missing</span> },
            { label: "TIN", render: (row) => (row.has_tin ? "On record" : <span className="text-destructive">Missing</span>) },
            { label: "Paid by", render: (row) => (row.payment_method === "bank" && !row.has_bank_account ? <span className="text-destructive">Bank, no account</span> : METHODS[row.payment_method]) },
          ]}
          actions={canManage ? (row) => <Button size="sm" variant="outline" onClick={() => setEditing(row)}>Edit</Button> : undefined}
        />
      </div>

      {editing ? (
        <FormDialog title={editing.name} description="The salary, TIN and bank account are in the employee profile." submit="Save" busy={saveProfile.isPending} onClose={() => setEditing(null)}
          onSubmit={(form) => saveProfile.mutate({ path: `/profiles/${editing.employee_id}`, method: "PUT", body: { pension_scheme: textOf(form, "pension_scheme"), pension_number: textOf(form, "pension_number"), payment_method: textOf(form, "payment_method") } })}>
          <Field><FieldLabel htmlFor="profile-scheme">Pension</FieldLabel><NativeSelect id="profile-scheme" name="pension_scheme" defaultValue={editing.pension_scheme}>{Object.entries(SCHEMES).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="profile-number">Pension number</FieldLabel><Input id="profile-number" name="pension_number" maxLength={60} defaultValue={editing.pension_number ?? ""} /></Field>
          <Field><FieldLabel htmlFor="profile-method">Paid by</FieldLabel><NativeSelect id="profile-method" name="payment_method" defaultValue={editing.payment_method}>{Object.entries(METHODS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
        </FormDialog>
      ) : null}
    </section>
  );
}
