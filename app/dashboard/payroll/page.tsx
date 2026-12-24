import type { Metadata } from "next";

import { PayrollHome } from "@/modules/payroll/components/payroll-home";

export const metadata: Metadata = {
  title: "Payroll Management | Hive",
  description:
    "Payslips, allowances, loans, attendance, tax and pension declarations, and leaving pay.",
};

export default function PayrollPage() {
  return <PayrollHome />;
}
