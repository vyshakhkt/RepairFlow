import { test } from "node:test";
import assert from "node:assert/strict";
import { hasConcurrentCapacity, localParts, zonedTimeToUtc } from "./schedule.js";
import { straightLineKm } from "./coverage.js";

test("converts workshop-local time to UTC independent of machine timezone", () => {
  assert.equal(zonedTimeToUtc("2026-12-14", "09:00", "Asia/Kolkata")?.toISOString(), "2026-12-14T03:30:00.000Z");
  assert.equal(localParts(new Date("2026-12-14T03:30:00.000Z"), "Asia/Kolkata").time, "09:00");
});

test("rejects invalid dates, hours, and nonexistent daylight-saving wall times", () => {
  assert.equal(zonedTimeToUtc("2026-02-30", "09:00", "Asia/Kolkata"), null);
  assert.equal(zonedTimeToUtc("2026-12-14", "25:00", "Asia/Kolkata"), null);
  assert.equal(zonedTimeToUtc("2026-03-08", "02:30", "America/New_York"), null);
});

test("capacity sweeper permits adjacent reservations and blocks overlapping over-capacity", () => {
  const t = (minutes: number) => new Date(Date.UTC(2026, 11, 14, 9, minutes));
  assert.equal(hasConcurrentCapacity(t(0), t(30), [{ startsAt: t(-30), endsAt: t(0) }], 1), true);
  assert.equal(hasConcurrentCapacity(t(0), t(60), [{ startsAt: t(15), endsAt: t(45) }], 1), false);
  assert.equal(hasConcurrentCapacity(t(0), t(60), [{ startsAt: t(15), endsAt: t(45) }], 2), true);
});

test("Haversine coverage uses straight-line distance", () => {
  assert.ok(Math.abs(straightLineKm(0, 0, 0, 1) - 111.2) < 0.3);
  assert.equal(straightLineKm(12.9716, 77.5946, 12.9716, 77.5946), 0);
});
