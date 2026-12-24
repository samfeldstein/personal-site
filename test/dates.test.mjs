import { test } from "node:test";
import assert from "node:assert/strict";
import { YEAR_MONTH, monthLabel, yearIn } from "../src/lib/dates.js";

test("yearIn uses the site's time zone, not the build machine's UTC", () => {
  const newYearsEve = new Date("2027-01-01T04:30:00Z");
  assert.equal(yearIn(newYearsEve, "America/Denver"), "2026");
  assert.equal(yearIn(newYearsEve, "UTC"), "2027");
});

test("monthLabel shows a month the way the pages do", () => {
  assert.equal(monthLabel("2026-01"), "Jan 2026");
  assert.equal(monthLabel("2024-12"), "Dec 2024");
});

test("YEAR_MONTH takes real months only", () => {
  assert.ok(YEAR_MONTH.test("2026-10"));
  for (const bad of ["2026-13", "2026-1", "2026-10-02", "Oct 2026"]) assert.ok(!YEAR_MONTH.test(bad), bad);
});
