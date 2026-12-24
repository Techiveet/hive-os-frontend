import api from "@/modules/shared/api/http";

export type VoucherKind = "receipt" | "requisition" | "issue" | "return" | "transfer" | "supplier_return" | "write_off";
export type VoucherStatus = "draft" | "approved" | "sent" | "posted" | "cancelled";
export type StoreGood = {
  id: number; name: string; sku: string; stock_code: string | null; uom: string; purchase_uom: string | null; conversion_factor: string;
  track_batches: boolean; track_expiry: boolean; track_serials: boolean; quantity_on_hand: string;
};
export type VoucherLine = {
  id: number; good_id: number; good: StoreGood | null; source_line_id: number | null; location_id: number | null; entered_uom: string | null; entered_quantity: number;
  quantity: number; rejected_quantity: number; reject_reason: string | null; issued_quantity: number; received_quantity: number | null; unit_cost: number | null; value: number | null;
  batch_number: string | null; expiry_date: string | null; serials: string[] | null; note: string | null;
  picks: { location: string | null; batch_number: string | null; quantity: number }[] | null;
};
type Named = { id: number; name: string } | null;
export type Voucher = {
  id: number; kind: VoucherKind; title: string; number: string; status: VoucherStatus; voucher_date: string; warehouse_id: number; location_id: number | null; to_location_id: number | null;
  source_voucher_id: number | null; party: string | null; person: string | null; purpose: string | null; reference: string | null; vehicle: string | null; notes: string | null;
  vat_applies: boolean; vat_amount: string | null; in_transit: boolean; extra_costs: { label: string; amount: number }[] | null; lines_count?: number;
  warehouse: Named; to_location?: { id: number; code: string; name: string | null; warehouse: Named } | null; source?: { id: number; number: string } | null;
  created_by: Named; approved_by: Named; posted_by: Named; received_by: Named; lines: VoucherLine[];
};
export type StoreOptions = {
  kinds: Record<VoucherKind, string>;
  purposes: Partial<Record<VoucherKind, Record<string, string>>>;
  own_use: string[];
  is_government: boolean;
  vat_registered: boolean;
  warehouses: { id: number; name: string; code: string; locations: { id: number; code: string; name: string | null }[] }[];
};
export type StoreReport = { title: string; about: string | null; filters: Record<string, string>; rows: Record<string, string | number | null>[]; totals: Record<string, string | number> };

const url = "/inventory/store";
export const storeApi = {
  options: async () => (await api.get<StoreOptions>(`${url}/options`)).data,
  goods: async (search: string) => (await api.get<StoreGood[]>(`${url}/goods`, { params: { search: search || undefined } })).data,
  list: async (params: Record<string, string | number | undefined>) => (await api.get<{ data: Voucher[]; total: number; current_page: number; last_page: number }>(`${url}/vouchers`, { params })).data,
  show: async (id: number) => (await api.get<{ data: Voucher }>(`${url}/vouchers/${id}`)).data.data,
  save: async (id: number | null, body: object) => (id ? await api.put<{ data: Voucher }>(`${url}/vouchers/${id}`, body) : await api.post<{ data: Voucher }>(`${url}/vouchers`, body)).data.data,
  act: async (id: number, action: "approve" | "post" | "cancel" | "arrive", body: object = {}) => (await api.post<{ data: Voucher }>(`${url}/vouchers/${id}/${action}`, body)).data.data,
  reports: async () => (await api.get<{ key: string; title: string }[]>(`${url}/reports`)).data,
  report: async (key: string, params: Record<string, string | number | undefined>) => (await api.get<StoreReport>(`${url}/reports/${key}`, { params })).data,
};
