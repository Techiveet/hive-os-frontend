"use client";

import { MyPayslips } from "@/modules/payroll/components/my-payslips";
import { EmployeeProfileWorkspace } from "./hr-profile-panel";

export function ProfileTab({ canManage }: { canManage: boolean }) {
  return (
    <div className="space-y-6">
      <MyPayslips />
      <EmployeeProfileWorkspace canManage={canManage} />
    </div>
  );
}
