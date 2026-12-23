/** Pure helpers for the job Finance workspace, kept free of React so they can be unit tested. */

export type ChargeRowActions = { approve: boolean; cancel: boolean; awaitingWorkflow: boolean };

/**
 * Which approval actions a revenue charge row offers. Mirrors the backend transition rules without changing them:
 * a draft charge can be approved (the backend moves it to `approved`, or to `pending_approval` when a Workflow chain
 * is configured) or cancelled. A charge already waiting on a Workflow chain is decided there, so it only shows a hint.
 */
export function chargeRowActions(status: string, canApprove: boolean): ChargeRowActions {
  return {
    approve: canApprove && status === "draft",
    cancel: canApprove && status === "draft",
    awaitingWorkflow: status === "pending_approval",
  };
}

export type CostRowActions = { approve: boolean; recordActual: boolean; awaitingWorkflow: boolean };

/**
 * Which actions a supplier cost row offers. Manually created costs are stored as `expected`
 * (there is no draft status). Approve submits `approve_job_cost` / `cost_approval_requested`.
 * A cost already waiting on a Workflow chain is decided there, and recording an actual amount
 * must not overwrite that pending submission.
 */
const VENDOR_BILLABLE_FROM_ACTUAL = ["approved", "accrued", "actual", "vendor_billed"];
const VENDOR_BILLABLE_FROM_EXPECTED = ["approved", "accrued", "vendor_billed"];

/**
 * Amount still available for a vendor bill. A positive actual amount is the ceiling.
 * An approved cost with no actual yet is billed from its expected amount, so approval
 * does not require recording an actual just to select the line. Unapproved costs contribute nothing.
 */
export function vendorBillableRemaining(cost: { status: string; actual_amount?: string | null; current_expected_amount?: string | null; vendor_billed_amount?: string | null; supplier?: { id: number } | null }): number {
  if (!cost.supplier?.id) {
    return 0;
  }
  const actual = Number(cost.actual_amount ?? 0);
  const expected = Number(cost.current_expected_amount ?? 0);
  const billed = Number(cost.vendor_billed_amount ?? 0);
  const ceiling = actual > 0
    ? (VENDOR_BILLABLE_FROM_ACTUAL.includes(cost.status) ? actual : 0)
    : (VENDOR_BILLABLE_FROM_EXPECTED.includes(cost.status) ? expected : 0);
  return Math.max(0, ceiling - billed);
}

export function costRowActions(status: string, canApprove: boolean, canRecordActual: boolean): CostRowActions {
  const awaitingWorkflow = status === "pending_approval";
  return {
    approve: canApprove && (status === "expected" || status === "estimated"),
    recordActual: canRecordActual && !awaitingWorkflow,
    awaitingWorkflow,
  };
}

export type AccrualRowActions = { approve: boolean; post: boolean; reverse: boolean };

/**
 * Accrual actions follow customer billing and vendor bill requests.
 * A draft or workflow-pending accrual must be approved before it can be posted.
 * Post is only offered once the accrual is approved, or when a previous posting failed and can be retried.
 * Reverse is only offered after Finance has posted the accrual journal.
 */
export function accrualRowActions(status: string, canManage: boolean): AccrualRowActions {
  return {
    approve: canManage && (status === "draft" || status === "pending_approval"),
    post: canManage && (status === "approved" || status === "failed"),
    reverse: canManage && status === "posted",
  };
}

/** Status the API reports after a charge transition, from the Axios response of the transition call. */
export function transitionedStatus(response: unknown): string | undefined {
  const body = (response as { data?: { status?: string; data?: { status?: string } } } | undefined)?.data;
  return body?.status ?? body?.data?.status;
}

export type MissingRate = { missing: true; message: string } | { missing: false };

/** The backend reports a missing conversion rate as a validation error keyed `exchange_rate`. */
export function missingRateError(error: unknown): MissingRate {
  const data = (error as { response?: { data?: { errors?: Record<string, string[]> } } })?.response?.data;
  const message = data?.errors?.exchange_rate?.[0];
  return message ? { missing: true, message } : { missing: false };
}

/** "USD 2,400.00 → ETB 312,000.00 @ 130" style note, or null when the record is already in the base currency. */
export function conversionNote(row: { currency?: string; base_currency?: string; base_amount?: string; exchange_rate_snapshot?: string }, baseCurrency?: string): { converted: boolean; text: string } | null {
  if (!row.currency || !baseCurrency) return null;
  if (row.base_currency && row.base_currency !== baseCurrency) return { converted: false, text: row.base_currency };
  if (row.currency === baseCurrency) return null;
  if (row.base_amount == null) return null;
  const rate = row.exchange_rate_snapshot ? Number(row.exchange_rate_snapshot).toString() : "";
  return { converted: true, text: `${baseCurrency} ${row.base_amount}${rate ? ` @ ${rate}` : ""}` };
}
