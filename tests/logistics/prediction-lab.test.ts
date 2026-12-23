import assert from "node:assert/strict";
import { activeModes, parseModes, PREDICTION_COLUMNS, selectedMode } from "../../modules/logistics/predictionLab";

// MAE is displayed from the API's real column. The old key ("validation_mae_minutes") never exists on a row.
const columnKeys = PREDICTION_COLUMNS.map(([key]) => key);
assert.ok(columnKeys.includes("mae_minutes"));
assert.ok(!columnKeys.includes("validation_mae_minutes"));
const apiRow = { id: 1, version: "median-v1", mode_code: "ROAD", status: "validated_experiment", sample_count: 12, mae_minutes: "60.0000", production_enabled: false };
for (const key of columnKeys) assert.ok(key in apiRow, `API row has no "${key}" column`);

// Only active modes are offered, in API order.
const modes = [
  { code: "OCEAN", name: "Ocean", is_active: true },
  { code: "ROAD", name: "Road", is_active: true },
  { code: "PIPELINE", name: "Pipeline", is_active: false },
];
assert.deepEqual(activeModes(modes).map((mode) => mode.code), ["OCEAN", "ROAD"]);
assert.deepEqual(activeModes(undefined), []);

// The selection is a real mode code: free text such as lowercase "ocean" can never be submitted.
assert.equal(selectedMode("", activeModes(modes)), "OCEAN");
assert.equal(selectedMode("ROAD", activeModes(modes)), "ROAD");
assert.equal(selectedMode("ocean", activeModes(modes)), "OCEAN");
assert.equal(selectedMode("PIPELINE", activeModes(modes)), "OCEAN");
assert.equal(selectedMode("ROAD", []), "");

// The transport-modes response is a plain array (as the live API returns it); a wrapped body also works.
const plain = [
  { id: 1, code: "AIR", name: "Air", is_active: true },
  { id: 2, code: "OCEAN", name: "Ocean", is_active: true },
  { id: 3, code: "RAIL", name: "Rail", is_active: true },
  { id: 4, code: "ROAD", name: "Road", is_active: true },
];
assert.deepEqual(parseModes(plain).map((mode) => mode.code), ["AIR", "OCEAN", "RAIL", "ROAD"]);
assert.deepEqual(parseModes({ data: plain }).map((mode) => mode.code), ["AIR", "OCEAN", "RAIL", "ROAD"]);
// With a plain array the dropdown is populated, a mode is preselected and Evaluate has a mode to send.
assert.equal(selectedMode("", activeModes(parseModes(plain))), "AIR");

// Malformed bodies never throw and offer no modes.
for (const bad of [null, undefined, "", "oops", 42, {}, { data: null }, { data: "x" }, { data: {} }, [null, 1, "x", {}, { code: "" }, { code: 5 }]]) {
  assert.deepEqual(parseModes(bad), [], `malformed body ${JSON.stringify(bad)} should yield no modes`);
}
// Valid entries survive next to malformed ones; a missing name falls back to the code.
assert.deepEqual(parseModes([null, { code: "ROAD" }, { code: "AIR", name: "Air" }]), [{ code: "ROAD", name: "ROAD" }, { code: "AIR", name: "Air" }]);

// Inactive modes are parsed but never offered or selected.
const withInactive = parseModes([...plain, { code: "PIPELINE", name: "Pipeline", is_active: false }]);
assert.equal(withInactive.length, 5);
assert.deepEqual(activeModes(withInactive).map((mode) => mode.code), ["AIR", "OCEAN", "RAIL", "ROAD"]);
assert.equal(selectedMode("PIPELINE", activeModes(withInactive)), "AIR");

console.log("prediction lab helpers ok");
