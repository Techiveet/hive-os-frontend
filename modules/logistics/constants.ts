import type { LogisticsOption } from "@/modules/logistics/types";

/** Canonical service types. The backend normalises to the same snake_case spelling, so rate lookups always match. */
export const SERVICE_TYPES = ["door_to_door", "door_to_port", "port_to_door", "port_to_port"] as const;

/** Every status the backend accepts for a forwarding job (ForwardingJob::STATUSES). */
export const JOB_STATUSES = ["draft", "booking_pending", "booked", "planned", "in_transit", "arrived", "customs_clearance", "ready_for_delivery", "delivered", "closed", "cancelled", "exception"] as const;

/** Import / export direction and load type drive customs, documents and applicable charges. */
export const SHIPMENT_DIRECTIONS = ["import", "export", "cross_trade", "domestic", "transit"] as const;
export const LOAD_TYPES = ["fcl", "lcl", "ftl", "ltl", "bulk", "breakbulk", "other"] as const;
export const LOAD_TYPE_LABELS: Record<string, string> = { fcl: "FCL (full container)", lcl: "LCL (shared container)", ftl: "FTL (full truck)", ltl: "LTL (part truck)", bulk: "Bulk", breakbulk: "Breakbulk", other: "Other" };

/** Which part of the journey a rate sheet prices when several are stacked in one quotation option. */
export const RATE_STAGES = ["origin", "main", "destination", "other"] as const;

export const BOOKING_STATUSES = ["draft", "requested", "pending_confirmation", "confirmed", "amended", "rejected", "cancelled", "completed"] as const;

/** Mirrors BookingService::TRANSITIONS so the UI only offers moves the server will accept. */
export const BOOKING_TRANSITIONS: Record<string, string[]> = {
  draft: ["requested", "cancelled"],
  requested: ["pending_confirmation", "confirmed", "rejected", "cancelled"],
  pending_confirmation: ["confirmed", "rejected", "cancelled"],
  confirmed: ["completed", "cancelled"],
  amended: ["confirmed", "completed", "cancelled"],
  rejected: [],
  cancelled: [],
  completed: [],
};

export const RATE_TYPES = ["carrier", "agent", "customer", "spot", "contract", "tariff"] as const;

export const RATE_BASES = ["flat", "per_shipment", "per_container", "per_teu", "per_feu", "per_kg", "per_chargeable_kg", "per_tonne", "per_cbm", "per_package", "percentage", "distance", "manual"] as const;

export const humanize = (value: string) => value.replaceAll("_", " ");

/** ISO timestamp -> value for <input type="datetime-local"> in the user's own time zone. */
export const toLocalInput = (value?: string | null): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** Convert a datetime-local value from the user's time zone to a UTC timestamp for the API. */
export const toUtcTimestamp = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid local date-time value");
  return date.toISOString();
};

export const toDateInput = (value?: string | null): string => (value ? value.slice(0, 10) : "");

type ApiErrorShape = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };

/** Prefer the specific field error over the generic "The given data was invalid." message. */
export const apiError = (error: unknown, fallback: string): string => {
  const data = (error as ApiErrorShape)?.response?.data;
  return Object.values(data?.errors ?? {})[0]?.[0] ?? data?.message ?? fallback;
};

export const optionLabel = (option: LogisticsOption) => (option.code ? `${option.code} — ${option.name}` : option.name);
