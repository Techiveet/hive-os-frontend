import api from "@/modules/shared/api/http";

export const documentKinds = {
  sales: "Quotes, invoices and receipts",
  pos_receipts: "Receipts and shift reports of the till",
  purchases: "Purchase orders, bills and payments",
  finance_reports: "Finance reports",
  payslips: "Payslips",
  payroll_reports: "Payroll sheets and declarations",
  attendance_reports: "Attendance reports",
  store_documents: "Store vouchers and stock papers",
  inventory_reports: "Stock reports",
  production_documents: "Production orders, job cards and quality certificates",
  production_reports: "Production reports",
} as const;

export type DocumentKind = keyof typeof documentKinds;
export type DocumentRule = { letterhead: boolean; watermark: boolean; seal: boolean; signing: boolean; workflow_id: number | null };
export type Watermark = { text: string | null; size: number; opacity: number; rotation: number; image: string | null };
export type DocumentRules = {
  kinds: Record<DocumentKind, DocumentRule>;
  watermark: Watermark;
  can_send_for_signing: boolean;
  workflows: { id: number; name: string }[];
};

export async function fetchDocumentRules(): Promise<DocumentRules> {
  return (await api.get<DocumentRules>("/settings/document-rules")).data;
}
