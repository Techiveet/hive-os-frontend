"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { payrollFetch } from "@/modules/payroll/api";
import type { Payslip, Settlement } from "@/modules/payroll/types";
import { Busy, SectionHead, money, payrollKey, today, usePayrollChange, usePayrollPeople } from "./payroll-ui";

type Ground = { key: string; label: string; severance: string; notice_by: "employee" | "employer" | null };

export function LeavingSection() {
  const people = usePayrollPeople();
  const [employee, setEmployee] = useState("");
  const [ground, setGround] = useState("resignation");
  const [lastDay, setLastDay] = useState(today());
  const [leaveDays, setLeaveDays] = useState("");
  const [pension, setPension] = useState(false);
  const [noNotice, setNoNotice] = useState(false);
  const [result, setResult] = useState<Settlement | null>(null);

  const saved = useQuery({ queryKey: payrollKey("settlement", employee), enabled: employee !== "", queryFn: () => payrollFetch<{ data: { grounds: Ground[]; saved: { payslip: Payslip | null } | null } }>(`/settlements/${employee}`) });
  const grounds = saved.data?.data.grounds ?? [];
  const rule = grounds.find((item) => item.key === ground) ?? grounds[0];
  const slip = saved.data?.data.saved?.payslip;
  const preview = usePayrollChange<{ data: Settlement }>("Worked out.", ({ data }) => setResult(data));
  const save = usePayrollChange("Final payslip saved as a draft. Approve it under Payslips.");
  const body = { ground: rule?.key, last_working_day: lastDay, pension_entitled: pension, notice_not_given: noNotice, unused_leave_days: leaveDays === "" ? null : Number(leaveDays) };
  const edit = <T,>(set: (value: T) => void) => (value: T) => { set(value); setResult(null); };

  return (
    <section className="space-y-5" aria-label="Leaving pay">
      <SectionHead title="Leaving pay" description="What an employee is owed on the last day: salary for the days worked, severance, notice, unused leave, less loans and tax." />
      <form className="grid gap-6 lg:grid-cols-2" onSubmit={(event) => { event.preventDefault(); preview.mutate({ path: `/settlements/${employee}/preview`, body }); }}>
        <div className="space-y-4">
          <Field><FieldLabel htmlFor="leaving-employee">Employee</FieldLabel><NativeSelect id="leaving-employee" required value={employee} onChange={(event) => { edit(setEmployee)(event.target.value); setLeaveDays(""); }}><NativeSelectOption value="" disabled>Choose an employee</NativeSelectOption>{people.data?.data.map((person) => <NativeSelectOption key={person.employee_id} value={person.employee_id}>{person.name} ({person.number})</NativeSelectOption>)}</NativeSelect></Field>
          {employee === "" ? null : <>
            <Field><FieldLabel htmlFor="leaving-ground">Reason</FieldLabel><NativeSelect id="leaving-ground" value={rule?.key ?? ""} onChange={(event) => { edit(setGround)(event.target.value); setPension(event.target.value === "retirement"); setNoNotice(false); }}>{grounds.map((item) => <NativeSelectOption key={item.key} value={item.key}>{item.label}</NativeSelectOption>)}</NativeSelect></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field><FieldLabel htmlFor="leaving-day">Last working day</FieldLabel><Input id="leaving-day" type="date" required value={lastDay} onChange={(event) => edit(setLastDay)(event.target.value)} /></Field>
              <Field><FieldLabel htmlFor="leaving-leave">Unused leave days</FieldLabel><Input id="leaving-leave" type="number" min="0" max="120" step="0.5" value={leaveDays} onChange={(event) => edit(setLeaveDays)(event.target.value)} /><FieldDescription>Empty takes the leave balance.</FieldDescription></Field>
            </div>
            {rule?.severance !== "never" ? <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5" checked={pension} onCheckedChange={(ticked) => edit(setPension)(ticked === true)} /><span>The employee will receive a pension<span className="block text-muted-foreground">There is no severance then.</span></span></label> : null}
            {rule?.notice_by ? <label className="flex items-start gap-3 text-sm"><Checkbox className="mt-0.5" checked={noNotice} onCheckedChange={(ticked) => edit(setNoNotice)(ticked === true)} /><span>The {rule.notice_by} did not give the notice the law asks for</span></label> : null}
            <Button type="submit" disabled={preview.isPending || !rule}><Busy busy={preview.isPending}>Work out</Busy></Button>
            {slip ? <p className="text-sm text-muted-foreground">Final payslip {slip.payslip_number} is {slip.status}: {money(slip.net_salary)} ETB.</p> : null}
          </>}
        </div>
        {result ? (
          <div className="space-y-4 rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{result.years_of_service} years of service, {money(result.monthly_salary)} ETB a month. {result.law}.{result.pay_by ? ` Pay by ${result.pay_by}.` : ""}</p>
            <ul>{result.lines.filter((line) => line.kind !== "employer").map((line, index) => <li key={index} className="flex justify-between gap-4 border-b py-1.5 text-sm"><span>{line.label}</span><span className="tabular-nums">{line.kind === "deduction" ? "-" : ""}{money(line.amount)}</span></li>)}</ul>
            <p className="flex justify-between text-lg font-semibold"><span>To pay</span><span className="tabular-nums">{money(result.totals.net_salary)} ETB</span></p>
            {result.notes.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{result.notes.map((note) => <li key={note}>{note}</li>)}</ul> : null}
            <Button type="button" disabled={save.isPending} onClick={() => save.mutate({ path: `/settlements/${employee}`, body })}><Busy busy={save.isPending}>Save final payslip</Busy></Button>
          </div>
        ) : null}
      </form>
    </section>
  );
}
