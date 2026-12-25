"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Approval, ShiftReport } from "./api";
import { money, paymentNames, type PaymentMethod } from "./api";

export function Field({ label, hint, className, ...input }: { label: string; hint?: ReactNode } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="h-11" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
export const Money = (props: ComponentProps<typeof Field>) => <Field inputMode="decimal" autoComplete="off" {...props} />;
export const Problem = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="rounded-lg border border-destructive px-3 py-2 text-sm">{children}</p> : null);

export function Rows({ rows }: { rows: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm tabular-nums">
      {rows.map(([name, value, strong]) => <div key={name} className={cn("col-span-2 grid grid-cols-subgrid", strong && "border-t pt-1.5 text-base font-semibold")}><dt>{name}</dt><dd className="text-right">{value}</dd></div>)}
    </dl>
  );
}

/** A manager signs with their own account. It is checked and never kept. */
export function ApprovalFields({ why, value, onChange }: { why: string; value: Approval; onChange: (value: Approval) => void }) {
  return (
    <fieldset className="grid gap-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Manager</legend>
      <p className="text-sm">{why}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Manager’s email" type="email" autoComplete="off" value={value.email} onChange={(event) => onChange({ ...value, email: event.target.value })} />
        <Field label="Manager’s password" type="password" autoComplete="new-password" value={value.password} onChange={(event) => onChange({ ...value, password: event.target.value })} />
      </div>
    </fieldset>
  );
}
export const noApproval: Approval = { email: "", password: "" };
export const approvalBody = (value: Approval) => (value.email && value.password ? { approval: value } : {});

export function ReportView({ report }: { report: ShiftReport }) {
  const name = (method: string) => paymentNames[method as PaymentMethod] ?? method;
  const { cash } = report;
  return (
    <div className="grid gap-6 md:grid-cols-3">
      <section className="space-y-2"><h3 className="font-semibold">Sales</h3>
        <Rows rows={[[`Sales (${report.sales.count})`, money(report.sales.total)], [`Returns (${report.returns.count})`, money(report.returns.total)], [`Voids (${report.voids.count})`, money(report.voids.total)], [`Discounts (${report.discounts.count})`, money(report.discounts.total)], ["Before VAT", money(report.net)], ["VAT", money(report.tax)], ["Total", money(report.total), true]]} /></section>
      <section className="space-y-2"><h3 className="font-semibold">Payments</h3>
        {report.payments.length || report.tables ? <Rows rows={[...report.payments.map((row): [string, string] => [`${name(row.method)} (${row.count})`, money(row.amount)]), ...(report.tables ? [[`Tables (${report.tables.orders})`, money(report.tables.total)] as [string, string]] : [])]} /> : <p className="text-sm text-muted-foreground">Nothing sold yet.</p>}</section>
      <section className="space-y-2"><h3 className="font-semibold">Cash in the drawer</h3>
        <Rows rows={[["At the start", money(cash.float)], ["Cash sales", money(cash.sales)], ...(report.tables ? [["Cash from tables", money(cash.tables)] as [string, string]] : []), ["Put in", money(cash.in)], ["Paid out", money(cash.out ? -cash.out : 0)], ["Taken to the bank", money(cash.drop ? -cash.drop : 0)], ["Should be there", money(cash.expected), true], ...(cash.counted === null ? [] : [["Counted", money(cash.counted)], ["Difference", money(cash.difference)]] as [string, string][])]} />
        {cash.reason ? <p className="text-sm">Reason: {cash.reason}</p> : null}</section>
    </div>
  );
}
