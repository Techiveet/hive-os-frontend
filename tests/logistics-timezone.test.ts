import assert from "node:assert/strict";
import { toLocalInput, toUtcTimestamp } from "../modules/logistics/constants";

process.env.TZ = "Africa/Addis_Ababa";

const utcTimestamp = toUtcTimestamp("2026-12-20T09:00");

assert.equal(utcTimestamp, "2026-12-20T06:00:00.000Z");
assert.equal(toLocalInput(utcTimestamp), "2026-12-20T09:00");
