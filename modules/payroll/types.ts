export type PersonRef = { id: number; primary_name: string; employee_number: string };

export type PayslipLine = {
  id: number;
  kind: "earning" | "deduction" | "employer";
  category: string;
  label: string;
  quantity: number | null;
  amount: number;
  exempt_amount: number;
};

export type PayslipStatus = "draft" | "approved" | "paid";

export type Payslip = {
  id: number;
  employee_id: number;
  payslip_number: string;
  payroll_type: string;
  pay_period_start: string;
  pay_period_end: string;
  basic_salary: string;
  transport_allowance: string;
  other_allowances: string;
  overtime_amount: string;
  gross_salary: string;
  taxable_income: string;
  income_tax: string;
  employee_pension: string;
  employer_pension: string;
  other_deductions: string;
  net_salary: string;
  status: PayslipStatus;
  notes: string | null;
  calculation: { warnings?: string[]; typed?: Record<string, unknown> } | null;
  employee?: PersonRef;
  lines?: PayslipLine[];
};

export type PayMonth = { name: string; starts_on: string; ends_on: string; is_current: boolean };

export type PayrollSettings = {
  weekly_hours: number;
  pay_calendar: "gregorian" | "ethiopian";
  transport_exempt_amount: number;
  transport_exempt_percent: number;
  deduction_limit_percent: number;
  severance_days_in_month: number;
  leave_days_in_month: number;
  final_pay_tax: "final_month" | "spread";
  employer_pension_number: string | null;
};

export type PayrollSettingsResponse = {
  data: {
    values: PayrollSettings;
    pension_schemes: Record<string, { employee: number; employer: number; name: string }>;
    pay_months: PayMonth[];
  };
};

export type PayComponent = {
  id: number;
  code: string;
  name: string;
  kind: "earning" | "deduction";
  category: string;
  calculation: "fixed" | "percent_basic" | "percent_gross";
  default_value: number | null;
  tax_rule: "taxable" | "exempt" | "transport" | "share_of_basic";
  exempt_percent: number | null;
  is_pensionable: boolean;
  is_prorated: boolean;
  is_active: boolean;
  assignments_count?: number;
};

export type PayAssignment = {
  id: number;
  employee_id: number;
  value: number | null;
  starts_on: string;
  ends_on: string | null;
  total_to_recover: number | null;
  recovered?: number;
  has_written_consent: boolean;
  paid_out_on: string | null;
  status: "active" | "paused" | "stopped";
  notes: string | null;
  component: PayComponent;
  employee: PersonRef;
};

export type PayrollProfile = {
  employee_id: number;
  name: string;
  number: string;
  salary: number;
  has_tin: boolean;
  has_bank_account: boolean;
  pension_scheme: string;
  pension_applied: { key: string; employee: number; employer: number; name: string };
  pension_number: string | null;
  payment_method: string;
};

export type StatutoryReport = {
  report: string;
  title: string;
  description: string;
  due_on: string | null;
  columns: { label: string; type: "text" | "money" }[];
  rows: (string | number | null)[][];
  totals: Record<string, number>;
  drafts: number;
};

export type Settlement = {
  ground_label: string;
  law: string;
  years_of_service: number;
  monthly_salary: number;
  unused_leave_days: number;
  notice_months: number;
  notice_by: "employee" | "employer" | null;
  pay_by: string | null;
  lines: PayslipLine[];
  notes: string[];
  totals: { gross_salary: number; net_salary: number };
};

export type Page<T> = { data: T[]; total: number; current_page: number; last_page: number };
