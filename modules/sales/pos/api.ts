import api from "@/modules/shared/api/http";

export type BusinessType = "supermarket" | "shop" | "cafe" | "restaurant";
export type PaymentMethod = "cash" | "card" | "telebirr" | "bank" | "credit" | "exchange";
export type Payment = { method: PaymentMethod; amount: number; tendered?: number | null; reference?: string | null };
export type Approval = { email: string; password: string };

export type Register = {
  id: number; name: string; code: string; business_type: BusinessType; warehouse_id: number; customer_id: number; outlet_id: number | null;
  receipt_size: "80mm" | "a4"; fiscal_machine_number: string | null; discount_limits: Record<string, number> | null; is_active: boolean;
  warehouse?: { id: number; name: string } | null; customer?: { id: number; name: string } | null; busy_with?: string | null;
};
export type ShiftStatus = "open" | "pending_approval" | "closed";
export type Shift = {
  id: number; register_id: number; z_number: number; cashier_id: number; cashier_name: string | null; status: ShiftStatus; opening_float: number; expected_cash: number | null;
  counted_cash: number | null; difference: number | null; difference_reason: string | null; opened_at: string; closed_at: string | null; register: Register; summary?: ShiftReport;
};
type Counted = { count: number; total: number };
export type ShiftReport = {
  sales: Counted; returns: Counted; voids: Counted; discounts: Counted; net: number; tax: number; total: number; grand_total: number;
  payments: { method: string; count: number; amount: number }[];
  movements: { type: "in" | "out" | "drop"; amount: number; reason: string; at: string }[];
  cash: { float: number; sales: number; in: number; out: number; drop: number; tables: number; expected: number; counted: number | null; difference: number | null; reason: string | null };
  tables: { cash: number; orders: number; total: number } | null;
};
export type Customer = { id: number; name: string; code: string; phone: string | null; credit_limit: string | number | null };
export type Options = {
  registers: Register[]; shift: Shift | null; my_discount_limit: number; can_approve: boolean; can_manage: boolean; cashier: { id: number; name: string };
  customers: Customer[]; categories: { id: number; name: string }[]; warehouses: { id: number; name: string; code: string }[];
  accounts: { id: number; code: string; name: string; type: string }[]; tables: boolean; fiscal_connected: boolean; waiting: number;
};
export type Product = {
  product_id: number; name: string; barcode: string | null; sku: string | null; category_id: number | null; image: string | null; unit: string | null; measured: boolean;
  available: number | null; unit_price: number; discount_percent: number; tax_percent: number; weighed?: number | null;
};
export type CartLine = { product: Product; quantity: number; discount: number };
export type CartBody = { customer_id?: number; discount_percent: number; lines: { product_id: number; quantity: number; discount_percent: number }[] };
export type SaleLine = { product_id: number; order_line_id?: number; description: string; unit: string | null; quantity: number; unit_price: number; discount_percent: number; tax_percent: number; damaged?: boolean };
export type Totals = { subtotal: number; discount_total: number; tax_total: number; total: number };
export type Quote = Totals & { quote_token: string; cash_payment_limit: number; needs_approval: boolean; lines: SaleLine[] };
export type Sale = Totals & {
  receipt_id: number; receipt_number: string; document_type: string; lines: SaleLine[]; payments?: Payment[]; change?: number; customer: string; sold_at?: string; issued_at: string; reason?: string | null;
};
export type Receipt = {
  id: number; kind: "sale" | "return" | "void"; receipt_number: string; total: number; sold_at: string; fiscal_number: string | null; reason: string | null; was_offline: boolean; snapshot: Sale;
  register: { id: number; name: string } | null; shift: { id: number; status: ShiftStatus; cashier_id?: number; cashier_name: string | null; z_number: number } | null; register_id: number | null;
};
export type ReceiptDetail = Receipt & {
  returns: { id: number; receipt_number: string; kind: string; total: number; sold_at: string }[]; original: { id: number; receipt_number: string } | null; payments: Payment[];
  returnable: { order_line_id: number; returned: number; left: number }[];
};
export type OfflineSale = {
  request_id: string; shift_id: number; sold_at: string; customer_id?: number; discount_percent: number; total: number; payments: Payment[];
  lines: { product_id: number; quantity: number; discount_percent: number; unit_price: number; list_discount: number }[];
};
export type SyncAnswer = { request_id: string; status: "booked" | "waiting" | "cancelled"; receipt?: Sale; reason?: string };
export type Conflict = {
  id: number; request_id: string; charged: number; reason: string; status: string; created_at: string; cashier_id: number; register: { id: number; name: string } | null;
  sale: { sold_at: string; lines: { product_id: number; quantity: number; unit_price: number }[]; payments: Payment[] };
};

export const paymentNames: Record<PaymentMethod, string> = { cash: "Cash", card: "Card", telebirr: "Telebirr", bank: "Bank transfer", credit: "On credit", exchange: "Exchange credit" };

const at = "/sales/register";
// The till keeps its own list of sales made without a connection, so the general queue must leave its requests alone.
const own = { skipOfflineQueue: true } as object;
const data = <T,>(answer: { data: { data: T } }): T => answer.data.data;

export const pos = {
  options: async () => data<Options>(await api.get(`${at}/options`)),
  saveRegister: async (id: number | null, body: object) => data<Register>(id ? await api.put(`${at}/registers/${id}`, body, own) : await api.post(`${at}/registers`, body, own)),
  outlets: async () => (await api.get<{ data?: { id: number; name: string }[] }>("/hospitality/outlets")).data.data ?? [],

  shifts: async () => (await api.get<{ data: Shift[] }>(`${at}/shifts`)).data.data,
  shift: async (id: number) => data<Shift & { summary: ShiftReport }>(await api.get(`${at}/shifts/${id}`)),
  openShift: async (body: { register_id: number; opening_float: number }) => data<Shift>(await api.post(`${at}/shifts`, body, own)),
  moveCash: async (id: number, body: object) => data(await api.post(`${at}/shifts/${id}/cash`, body, own)),
  closeShift: async (id: number, body: object) => data<Shift>(await api.post(`${at}/shifts/${id}/close`, body, own)),
  approveShift: async (id: number) => data<Shift>(await api.post(`${at}/shifts/${id}/approve`, null, own)),

  products: async (params: { search?: string; category_id?: number; customer_id?: number; page?: number }) => (await api.get<{ data: Product[]; has_more: boolean }>(`${at}/products`, { params })).data,
  barcode: async (barcode: string, customer_id?: number) => data<Product>(await api.get(`${at}/barcode`, { params: { barcode, customer_id } })),
  quote: async (cart: CartBody) => data<Quote>(await api.post(`${at}/quote`, cart, own)),
  checkout: async (body: CartBody & { request_id: string; quote_token: string; payments: Payment[]; approval?: Approval; held_id?: number }) => data<Sale>(await api.post(`${at}/checkout`, body, { ...own, timeout: 20000 })),
  sync: async (shift_id: number, sales: OfflineSale[]) => data<SyncAnswer[]>(await api.post(`${at}/sync`, { shift_id, sales: sales.map(({ shift_id: _, ...sale }) => sale) }, own)),
  conflicts: async () => data<Conflict[]>(await api.get(`${at}/conflicts`)),
  settle: async (id: number, body: { action: "accept" | "cancel"; reason?: string }) => data(await api.post(`${at}/conflicts/${id}`, body, own)),

  held: async () => data<{ id: number; label: string; cart: { lines: CartLine[]; customer?: number; discount?: number }; created_at: string }[]>(await api.get(`${at}/held`)),
  hold: async (label: string, cart: object) => data(await api.post(`${at}/held`, { label, cart }, own)),
  dropHeld: async (id: number) => { await api.delete(`${at}/held/${id}`, own); },

  receipts: async (search: string, page: number) => (await api.get<{ data: Receipt[]; next_page_url: string | null }>(`${at}/receipts`, { params: { search, page } })).data,
  receipt: async (id: number) => data<ReceiptDetail>(await api.get(`${at}/receipts/${id}`)),
  fiscalNumber: async (id: number, fiscal_number: string) => data(await api.put(`${at}/receipts/${id}/fiscal-number`, { fiscal_number }, own)),
  takeBack: async (id: number, body: object) => data<Sale>(await api.post(`${at}/receipts/${id}/return`, body, own)),
  voidSale: async (id: number, body: object) => data<Sale>(await api.post(`${at}/receipts/${id}/void`, body, own)),
};

const birr = new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (value: number | string | null | undefined) => birr.format(Number(value ?? 0) || 0);
export const plain = (value: number) => String(Math.round(value * 1000) / 1000);
export const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export const when = (value: string) => new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Pages opened over plain http in a shop's own network have no crypto.randomUUID. */
export const newId = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

/** The same sum the server makes, so that a price is right before it answers and when it cannot. */
export function totals(lines: CartLine[], whole: number): Totals & { given: number } {
  let subtotal = 0, discount = 0, tax = 0, given = 0;
  for (const { product, quantity, discount: own } of lines) {
    const here = 1 - (1 - own / 100) * (1 - whole / 100);
    const off = 1 - (1 - product.discount_percent / 100) * (1 - here);
    const gross = quantity * product.unit_price;
    subtotal += gross; discount += gross * off; tax += gross * (1 - off) * (product.tax_percent / 100); given = Math.max(given, here * 100);
  }
  return { subtotal: cents(subtotal), discount_total: cents(discount), tax_total: cents(tax), total: cents(subtotal - discount + tax), given };
}

/** Sends a PDF to the printer of this device, or opens it where the browser cannot print from the page. */
export async function printPdf(path: string, paper: "80mm" | "a4", open = false) {
  const blob = (await api.get<Blob>(`${at}/${path}`, { params: { paper }, responseType: "blob" })).data;
  const url = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
  if (open || /android|iphone|ipad/i.test(navigator.userAgent)) {
    const link = document.createElement("a");
    link.href = url; link.target = "_blank"; link.rel = "noopener"; link.click();
    return;
  }
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.src = url;
  frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
  document.body.append(frame);
}
