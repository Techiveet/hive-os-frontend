import assert from "node:assert/strict";
import { toLocalInput, toUtcTimestamp } from "../modules/logistics/constants";

process.env.TZ = "Africa/Addis_Ababa";

const enteredLocalTime = "2026-12-17T10:30";
const utcTimestamp = toUtcTimestamp(enteredLocalTime);

assert.equal(utcTimestamp, "2026-12-17T07:30:00.000Z");
assert.equal(toLocalInput(utcTimestamp), enteredLocalTime);
assert.match(
  new Date("2026-12-17T07:30:00+00:00").toLocaleString("en-GB"),
  /10:30:00/,
);

process.env.TZ = "America/New_York";
const newYorkUtcTimestamp = toUtcTimestamp(enteredLocalTime);

assert.equal(newYorkUtcTimestamp, "2026-12-17T15:30:00.000Z");
assert.match(
  new Date(newYorkUtcTimestamp ?? "").toLocaleString("en-GB"),
  /10:30:00/,
);
