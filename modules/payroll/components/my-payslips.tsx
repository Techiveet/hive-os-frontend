"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { payrollDownload, payrollFetch } from "@/modules/payroll/api";
import type { Page, Payslip } from "@/modules/payroll/types";
import { PayslipLines, StatusBadge } from "./payslips-section";
import { PayTable, SectionHead, money, payrollKey } from "./payroll-ui";

/** The signed-in employee's own payslips. Shows nothing to people who are not employees. */
export function MyPayslips() {
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const list = useQuery({ queryKey: payrollKey("mine"), retry: false, queryFn: () => payrollFetch<Page<Payslip>>("/my-payslips") });
  if (list.isError || !list.data?.data.length) return null;
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6" aria-label="My payslips">
      <SectionHead title="My payslips" description="Approved and paid payslips. Tell payroll soon if something looks wrong." />
      <PayTable
        rows={list.data.data}
        getKey={(row) => row.id}
        empty=""
        columns={[
          { label: "Period", render: (row) => `${row.pay_period_start} to ${row.pay_period_end}` },
          { label: "Gross", end: true, render: (row) => money(row.gross_salary) },
          { label: "Net", end: true, render: (row) => <strong>{money(row.net_salary)}</strong> },
          { label: "Status", render: (row) => <StatusBadge status={row.status} /> },
        ]}
        actions={(row) => <><Button size="sm" variant="outline" onClick={() => setViewing(row)}>Open</Button><Button size="sm" variant="ghost" onClick={() => void payrollDownload(`/my-payslips/${row.id}/pdf`, `${row.payslip_number}.pdf`).catch((error: Error) => toast.error(error.message))}><Download aria-hidden="true" />PDF</Button></>}
      />
      {viewing ? <Dialog open onOpenChange={(open) => { if (!open) setViewing(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{viewing.payslip_number}</DialogTitle><DialogDescription>{viewing.pay_period_start} to {viewing.pay_period_end}</DialogDescription></DialogHeader><PayslipLines payslip={viewing} /></DialogContent></Dialog> : null}
    </section>
  );
}
