/** Columns of the ETA prediction experiments table. Keys must match the API row (the model's DB columns). */
export const PREDICTION_COLUMNS: Array<[string, string]> = [
  ["version", "Version"],
  ["mode_code", "Mode"],
  ["status", "Status"],
  ["sample_count", "Samples"],
  ["mae_minutes", "MAE minutes"],
];

export type TransportModeOption = { code: string; name: string; is_active?: boolean };

/**
 * Reads the transport-modes response body. The API returns a plain array (resource wrapping is off), but a
 * wrapped {data: [...]} body is accepted too. Anything else, or an entry without a code, yields nothing.
 */
export function parseModes(body: unknown): TransportModeOption[] {
  const list = Array.isArray(body) ? body : (body as { data?: unknown } | null | undefined)?.data;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item): TransportModeOption[] => {
    if (!item || typeof item !== "object") return [];
    const { code, name, is_active } = item as { code?: unknown; name?: unknown; is_active?: unknown };
    if (typeof code !== "string" || code.trim() === "") return [];
    return [{ code, name: typeof name === "string" && name !== "" ? name : code, ...(typeof is_active === "boolean" ? { is_active } : {}) }];
  });
}

/** Active modes, in the order the API returned them. Inactive modes cannot be evaluated. */
export function activeModes(modes: TransportModeOption[] | undefined): TransportModeOption[] {
  return (modes ?? []).filter((mode) => mode.is_active !== false && Boolean(mode.code));
}

/** The mode to preselect: the user's choice if it is still available, otherwise the first active mode. */
export function selectedMode(choice: string, modes: TransportModeOption[]): string {
  return modes.some((mode) => mode.code === choice) ? choice : (modes[0]?.code ?? "");
}
