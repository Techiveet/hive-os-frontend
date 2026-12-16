import assert from "node:assert/strict";
import { test } from "node:test";
import { toLocalInput, toUtcTimestamp } from "@/modules/logistics/constants";

test("Customs datetime inputs convert between Addis local time and UTC", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "Africa/Addis_Ababa";

  try {
    const utc = toUtcTimestamp("2026-12-16T03:00");
    assert.equal(utc, "2026-12-16T00:00:00.000Z");
    assert.equal(toLocalInput(utc), "2026-12-16T03:00");
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});
