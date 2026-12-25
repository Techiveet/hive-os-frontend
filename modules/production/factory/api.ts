import { useQuery } from "@tanstack/react-query";
import api from "@/modules/shared/api/http";

export type Named = { id: number; name: string };
export type FactoryGood = { id: number; name: string; sku: string; stock_code: string | null; uom: string; purchase_uom: string | null; conversion_factor: string; quantity_on_hand: string };
export type Parameter = { id: number; name: string; kind: "number" | "yes_no" | "text"; unit: string | null; minimum: number | null; maximum: number | null; method: string | null; is_critical: boolean };
export type TestPlan = { id: number; name: string; stage: "incoming" | "in_process" | "final"; good_id: number | null; good?: Named | null; is_required: boolean; is_active: boolean; sampling: string | null; reference: string | null; parameters: Parameter[] };
export type Shift = { id: number; name: string; starts_at: string; ends_at: string; break_minutes: number; is_active: boolean };
export type FactoryOptions = {
  factory: { type: string | null; name: string | null; screens: string[]; book_deposits: boolean };
  types: Record<string, string>;
  lines: { id: number; name: string; code: string; line_type: string; service_asset_id: number | null }[];
  warehouses: { id: number; name: string; code: string; locations: { id: number; code: string; name: string | null }[] }[];
  plans: TestPlan[]; shifts: Shift[]; suppliers: Named[]; sees_costs: boolean;
};
export type RecipeKind = "make" | "pack" | "subcontract" | "phantom";
export type RecipeItem = { id: number; good_id: number; good: FactoryGood | null; role: "input" | "co_product" | "by_product"; quantity_per_unit: string; uom: string; scrap_percent: string; issue_method: "manual" | "backflush"; cost_share_percent: number; is_critical: boolean; notes: string | null };
export type RecipeStep = { id: number; name: string; production_line_id: number | null; line: Named | null; setup_minutes: number; run_minutes: number; quality_plan_id: number | null; instructions: string | null };
export type Recipe = {
  id: number; code: string; name: string; version: number; status: "draft" | "active" | "archived"; kind: RecipeKind; good_id: number | null; good: FactoryGood | null; product?: Named | null; batch_quantity: string; uom: string | null;
  expected_yield_percent: string; shelf_life_days: number | null; effective_from: string | null; notes: string | null; items: RecipeItem[]; operations: RecipeStep[]; items_count?: number; operations_count?: number;
};
export type RecipeCost = {
  quantity: number; materials: number; labour: number; machine: number; overhead: number; by_products: number; co_product_share: number; total: number; unit: number;
  lines: { good_id: number; name: string; unit: string; quantity: number; unit_cost: number; cost: number }[]; steps: { name: string; line: string | null; minutes: number; labour_cost: number; machine_cost: number; overhead_cost: number }[];
};
export type OrderStep = { id: number; name: string; status: "waiting" | "running" | "paused" | "done"; production_line_id: number | null; line: Named | null; setup_minutes: number; run_minutes_per_unit: number; actual_minutes: number; good_quantity: number; reject_quantity: number; quality_plan_id: number | null; operator?: Named | null; running_since: string | null; instructions: string | null; notes: string | null };
export type Check = { id: number; number: string; plan_name: string; stage: string; result: "passed" | "failed"; results: (Parameter & { value: number | string | boolean; passed: boolean | null })[]; batch_number: string | null; sample: string | null; notes: string | null; tested_at: string; good?: Named | null; tested_by?: Named | null; order?: { id: number; order_number: string } | null };
export type Order = {
  id: number; order_number: string; batch_number: string; status: string; qa_status: string; qa_notes: string | null; kind: string; priority: string; good_id: number | null; good: (Named & { uom: string }) | null; product?: Named | null; bom: { id: number; code: string; version: number } | null;
  line: Named | null; supplier: Named | null; production_line_id: number | null; planned_quantity: string; produced_quantity: string; rejected_quantity: string; received_quantity: string; uom: string; scheduled_start_at: string | null; scheduled_end_at: string | null; actual_start_at: string | null; actual_end_at: string | null;
  manufactured_on: string | null; expires_on: string | null; input_warehouse_id: number | null; output_warehouse_id: number | null; needs_release: boolean; notes: string | null;
  planned_unit_cost?: number; material_cost?: number; labour_cost?: number; machine_cost?: number; overhead_cost?: number; service_cost?: number; received_value?: number; waste_value?: number; variance?: number;
  parent: { id: number; order_number: string } | null; children: { id: number; order_number: string; status: string; good: Named | null; planned_quantity: string }[];
  consumptions: { id: number; good_id: number | null; good: (Named & { uom: string }) | null; planned_quantity: string; actual_quantity: string; uom: string; issue_method: "manual" | "backflush"; reservations: { location_id: number; batch_number: string | null; quantity: number }[] | null; notes: string | null; value?: number }[];
  operations: OrderStep[];
  material_moves: { id: number; direction: "issue" | "return"; good: (Named & { uom: string }) | null; quantity: number; returned_quantity: number; batch_number: string | null; value?: number; created_at: string }[];
  outputs: { id: number; kind: string; good: (Named & { uom: string }) | null; quantity: number; batch_number: string | null; location: { id: number; code: string } | null; reason: string | null; unit_cost?: number; value?: number; created_at: string }[];
  checks: Check[]; qa_decided_by?: Named | null; qa_decided_at?: string | null;
};
export type OrderAnswer = { data: Order; required_tests: { plan: TestPlan; check: Check | null; passed: boolean }[]; others: RecipeItem[]; short?: { name: string; needed: number; short: number; unit: string }[]; in_progress?: number };
export type Paged<T> = { data: T[]; current_page: number; last_page: number; total: number };
export type Plan = { id: number; number: string; from_date: string; to_date: string; created_at: string; lines_count?: number; lines?: { id: number; action: "make" | "buy"; good: (Named & { uom: string }) | null; needed: number; available: number; coming: number; suggested: number; start_on: string; due_on: string; sources: Record<string, number>; production_order_id: number | null; requisition_id: number | null; order: { id: number; order_number: string } | null }[] };
export type FloorOrder = { id: number; order_number: string; batch_number: string; status: string; priority: string; uom: string; good: string; line: string | null; planned_quantity: number; made: number; rejected: number; steps: OrderStep[]; materials_open: { name: string; quantity: number; unit: string }[] };
export type LotFacts = { good_id: number; name: string; code: string; unit: string; batch_number: string; made: string | null; expires: string | null; status: string | null; qa_status: string | null; quantity_made: number; orders: { id: number; order_number: string }[] };
export type LotSource = { good_id: number; name: string; unit: string; batch_number: string | null; quantity: number; order: string | null; expires: string | null; received: string | null; supplier: string | null; made_from: LotSource[] };
export type LotExit = { date: string; quantity: number; document: string; party: string | null; phone: string | null };
export type Trace = { lot: LotFacts; made_from: LotSource[]; went_into: LotFacts[]; where_now: { warehouse: string | null; place: string | null; quantity: number }[]; left: LotExit[]; checks: Check[]; recall: Recall | null };
export type Recall = { id: number; number: string; good: (Named & { uom: string }) | null; batch_number: string; reason: string; status: "open" | "closed"; lots: (LotFacts & { in_store: number; out: number; left: LotExit[] })[]; returned_quantity: number | null; outcome: string | null; created_at: string; opened_by: Named | null };
export type ItemSetting = { supply: "make" | "buy"; lead_time_days: number; lot_size: number; needs_release: boolean; litres_per_unit: number | null; ex_factory_price: number | null; excise_percent: number | null; excise_per_litre: number | null; standard_code: string | null; registration_number: string | null; storage_note: string | null };
export type Report = { title: string; about: string | null; filters: Record<string, string>; rows: Record<string, string | number | null>[]; totals: Record<string, string | number> };
export type Machines = { assets: Named[]; lines: { id: number; name: string; service_asset_id: number | null; due: { name: string; due_on: string; days: number }[] }[] };
export type RosterEntry = { id: number; work_date: string; shift_id: number; production_line_id: number; supervisor_id: number | null; crew: string | null; supervisor: Named | null };

const url = "/production/factory";
const read = async <T,>(path: string, params?: object) => (await api.get<T>(`${url}${path}`, { params })).data;
const post = async <T,>(path: string, body: object = {}) => (await api.post<T>(`${url}${path}`, body)).data;
const put = async <T,>(path: string, body: object) => (await api.put<T>(`${url}${path}`, body)).data;

export const factoryApi = {
  options: () => read<FactoryOptions>("/options"),
  setup: (body: { type: string; book_deposits: boolean; starter: boolean }) => put<FactoryOptions["factory"]>("/setup", body),
  goods: (search: string) => read<FactoryGood[]>("/goods", { search }),
  item: (good: number) => read<ItemSetting>(`/goods/${good}`),
  saveItem: (good: number, body: object) => put<ItemSetting>(`/goods/${good}`, body),
  floor: (line?: number) => read<FloorOrder[]>("/floor", { line_id: line }),
  saveShift: (id: number | null, body: object) => (id ? put<Shift>(`/shifts/${id}`, body) : post<Shift>("/shifts", body)),
  roster: (from: string) => read<{ from: string; people: Named[]; entries: RosterEntry[] }>("/roster", { from }),
  saveRoster: (body: object) => put<RosterEntry | null>("/roster", body),
  machines: () => read<Machines>("/machines"),
  repair: (line: number, body: object) => post<{ number: string }>(`/machines/${line}/repair`, body),
  recipes: (params: object) => read<Paged<Recipe>>("/recipes", params),
  recipe: (id: number) => read<{ data: Recipe; cost: RecipeCost | null }>(`/recipes/${id}`),
  saveRecipe: (id: number | null, body: object) => (id ? put<{ data: Recipe }>(`/recipes/${id}`, body) : post<{ data: Recipe }>("/recipes", body)),
  recipeAct: (id: number, action: "activate" | "version") => post<{ data: Recipe }>(`/recipes/${id}/${action}`),
  deleteRecipe: async (id: number) => { await api.delete(`${url}/recipes/${id}`); },
  orders: (params: object) => read<Paged<Order>>("/orders", params),
  order: (id: number) => read<OrderAnswer>(`/orders/${id}`),
  createOrder: (body: object) => post<OrderAnswer>("/orders", body),
  updateOrder: (id: number, body: object) => put<OrderAnswer>(`/orders/${id}`, body),
  orderAct: (id: number, action: string, body: object = {}) => post<OrderAnswer>(`/orders/${id}/${action}`, body),
  plans: () => read<Plan[]>("/plans"),
  plan: (id: number) => read<Plan>(`/plans/${id}`),
  makePlan: (until: string) => post<Plan>("/plans", { until }),
  carryOut: (id: number, lines: number[]) => post<Plan>(`/plans/${id}/carry-out`, { lines }),
  capacity: () => read<{ weeks: string[]; lines: { id: number; name: string; code: string; hours: number; weeks: { hours: number; percent: number | null; orders: string[] }[] }[] }>("/capacity"),
  forecast: () => read<{ id: number; good_id: number; good: (Named & { uom: string }) | null; month: string; quantity: number }[]>("/forecast"),
  saveForecast: (body: object) => put<unknown>("/forecast", body),
  testPlans: () => read<TestPlan[]>("/quality/plans"),
  saveTestPlan: (id: number | null, body: object) => (id ? put<TestPlan>(`/quality/plans/${id}`, body) : post<TestPlan>("/quality/plans", body)),
  checks: (params: object) => read<Paged<Check>>("/quality/checks", params),
  recordCheck: (body: object) => post<Check>("/quality/checks", body),
  trace: (batch: string, good_id?: number) => read<Trace>("/lots", { batch, good_id }),
  recalls: () => read<Recall[]>("/recalls"),
  recall: (body: object) => post<Recall>("/recalls", body),
  closeRecall: (id: number, body: object) => post<Recall>(`/recalls/${id}/close`, body),
  reports: () => read<{ key: string; title: string; period: boolean }[]>("/reports"),
  report: (key: string, params: object) => read<Report>(`/reports/${key}`, params),
};

export const useFactory = () => useQuery({ queryKey: ["factory", "options"], queryFn: factoryApi.options, staleTime: 60_000 });
