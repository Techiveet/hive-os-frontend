"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { DeclarationsSection } from "./declarations-section";
import { LeavingSection } from "./leaving-section";
import { PayItemsSection } from "./pay-items-section";
import { PayrollSettingsSection } from "./payroll-settings-section";
import { PayrollWorkspace } from "./payroll-workspace";
import { PayslipsSection } from "./payslips-section";
import { usePayrollSettings } from "./payroll-ui";

export function PayrollHome() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("manage_payroll");
  const canSeePay = canManage || hasPermission("view_payroll");
  const settings = usePayrollSettings();
  const data = settings.data?.data;

  return (
    <main className="space-y-6 p-4 sm:p-6" aria-labelledby="payroll-heading">
      <header><h1 id="payroll-heading" className="text-2xl font-semibold">Payroll</h1><p className="text-sm text-muted-foreground">Pay your people right and on time, with the lists the tax office, the pension fund and the bank ask for.</p></header>
      {canSeePay ? (
        <Tabs defaultValue="payslips" className="gap-6">
          <TabsList aria-label="Payroll" className="w-full max-w-full flex-wrap justify-start gap-1 group-data-[orientation=horizontal]/tabs:h-auto sm:w-fit [&>button]:h-auto [&>button]:min-h-9 [&>button]:flex-none">
            <TabsTrigger value="payslips">Payslips</TabsTrigger>
            <TabsTrigger value="items">Allowances and loans</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="declarations">Tax, pension, bank</TabsTrigger>
            {canManage ? <TabsTrigger value="leaving">Leaving pay</TabsTrigger> : null}
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          {settings.isError ? <p role="alert" className="text-sm text-destructive">{settings.error.message}</p> : null}
          {settings.isLoading ? <div role="status" aria-label="Loading payroll" className="h-40 animate-pulse rounded-lg bg-muted" /> : null}
          {data ? <>
            <TabsContent value="payslips"><PayslipsSection key={data.values.pay_calendar} months={data.pay_months} canManage={canManage} /></TabsContent>
            <TabsContent value="items"><PayItemsSection canManage={canManage} /></TabsContent>
            <TabsContent value="attendance"><PayrollWorkspace months={data.pay_months} /></TabsContent>
            <TabsContent value="declarations"><DeclarationsSection key={data.values.pay_calendar} months={data.pay_months} canManage={canManage} /></TabsContent>
            {canManage ? <TabsContent value="leaving"><LeavingSection /></TabsContent> : null}
            <TabsContent value="settings"><PayrollSettingsSection values={data.values} canManage={canManage} /></TabsContent>
          </> : null}
        </Tabs>
      ) : <PayrollWorkspace months={[]} />}
    </main>
  );
}
