import assert from "node:assert/strict";
import { test } from "node:test";
import { accrualRowActions, chargeRowActions, costRowActions, conversionNote, missingRateError, transitionedStatus, vendorBillableRemaining } from "@/modules/logistics/financeActions";

test("draft revenue charges can be approved or cancelled by approvers", () => {
  assert.deepEqual(chargeRowActions("draft", true), { approve: true, cancel: true, awaitingWorkflow: false });
});

test("users without approval permission get no charge actions", () => {
  assert.deepEqual(chargeRowActions("draft", false), { approve: false, cancel: false, awaitingWorkflow: false });
});

test("charges waiting on a workflow chain show a hint, not a second approve button", () => {
  assert.deepEqual(chargeRowActions("pending_approval", true), { approve: false, cancel: false, awaitingWorkflow: true });
});

test("approved and later charges offer no approval actions and are not forced to ready_to_bill", () => {
  for (const status of ["approved", "ready_to_bill", "partially_billed", "billed", "credited", "cancelled"]) {
    assert.deepEqual(chargeRowActions(status, true), { approve: false, cancel: false, awaitingWorkflow: false });
  }
});

test("expected supplier costs can be approved, and a pending workflow hides the approve and record actions", () => {
  assert.deepEqual(costRowActions("expected", true, true), { approve: true, recordActual: true, awaitingWorkflow: false });
  assert.deepEqual(costRowActions("estimated", true, true), { approve: true, recordActual: true, awaitingWorkflow: false });
  assert.deepEqual(costRowActions("expected", false, true), { approve: false, recordActual: true, awaitingWorkflow: false });
  assert.deepEqual(costRowActions("pending_approval", true, true), { approve: false, recordActual: false, awaitingWorkflow: true });
  assert.deepEqual(costRowActions("draft", true, true), { approve: false, recordActual: true, awaitingWorkflow: false });
  for (const status of ["approved", "accrued", "actual", "vendor_billed", "settled"]) {
    assert.deepEqual(costRowActions(status, true, true), { approve: false, recordActual: true, awaitingWorkflow: false });
  }
});

test("an approved cost with a zero actual is billable from its expected amount", () => {
  const supplier = { id: 7 };
  assert.equal(vendorBillableRemaining({ status: "approved", actual_amount: "0.00", current_expected_amount: "120.00", vendor_billed_amount: "0.00", supplier }), 120);
  assert.equal(vendorBillableRemaining({ status: "actual", actual_amount: "400.00", current_expected_amount: "400.00", vendor_billed_amount: "0.00", supplier }), 400);
  assert.equal(vendorBillableRemaining({ status: "expected", actual_amount: "0.00", current_expected_amount: "120.00", vendor_billed_amount: "0.00", supplier }), 0);
  assert.equal(vendorBillableRemaining({ status: "pending_approval", actual_amount: "0.00", current_expected_amount: "120.00", vendor_billed_amount: "0.00", supplier }), 0);
  assert.equal(vendorBillableRemaining({ status: "approved", actual_amount: "90.00", current_expected_amount: "120.00", vendor_billed_amount: "0.00", supplier }), 90);
  assert.equal(vendorBillableRemaining({ status: "accrued", actual_amount: "0.00", current_expected_amount: "50.00", vendor_billed_amount: "0.00" }), 0);
});

test("draft and pending accruals can be approved, and only approved or failed accruals can be posted", () => {
  assert.deepEqual(accrualRowActions("draft", true), { approve: true, post: false, reverse: false });
  assert.deepEqual(accrualRowActions("pending_approval", true), { approve: true, post: false, reverse: false });
  assert.deepEqual(accrualRowActions("approved", true), { approve: false, post: true, reverse: false });
  assert.deepEqual(accrualRowActions("failed", true), { approve: false, post: true, reverse: false });
  assert.deepEqual(accrualRowActions("posted", true), { approve: false, post: false, reverse: true });
  for (const status of ["posting", "reversed", "settled"]) {
    assert.deepEqual(accrualRowActions(status, true), { approve: false, post: false, reverse: false });
  }
  assert.deepEqual(accrualRowActions("draft", false), { approve: false, post: false, reverse: false });
  assert.deepEqual(accrualRowActions("approved", false), { approve: false, post: false, reverse: false });
  assert.deepEqual(accrualRowActions("posted", false), { approve: false, post: false, reverse: false });
});

test("transition response status is read for both approved and pending_approval", () => {
  assert.equal(transitionedStatus({ data: { data: { status: "pending_approval" } } }), "pending_approval");
  assert.equal(transitionedStatus({ data: { status: "approved" } }), "approved");
  assert.equal(transitionedStatus(undefined), undefined);
});

test("a missing exchange rate validation error is recognised and carries its message", () => {
  const error = { response: { data: { message: "x", errors: { exchange_rate: ["No exchange rate from USD to ETB"] } } } };
  assert.deepEqual(missingRateError(error), { missing: true, message: "No exchange rate from USD to ETB" });
  assert.deepEqual(missingRateError({ response: { data: { errors: { status: ["bad"] } } } }), { missing: false });
});

test("conversion notes show base amounts for foreign records and flag unconverted legacy ones", () => {
  assert.equal(conversionNote({ currency: "ETB", base_currency: "ETB", base_amount: "10.00" }, "ETB"), null);
  assert.deepEqual(conversionNote({ currency: "USD", base_currency: "ETB", base_amount: "312000.00", exchange_rate_snapshot: "130.00000000" }, "ETB"), { converted: true, text: "ETB 312000.00 @ 130" });
  assert.deepEqual(conversionNote({ currency: "USD", base_currency: "USD", base_amount: "2400.00" }, "ETB"), { converted: false, text: "USD" });
});
