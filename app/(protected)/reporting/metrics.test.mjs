import assert from "node:assert/strict";
import { test } from "node:test";
import { csvCell, metricsCsv, metricValue, rows, selectFilters } from "./metrics.ts";

test("date selection uses calendar days and rejects reversed or invalid filters", () => {
  assert.deepEqual(selectFilters({}, "2024-03-01", true).data, {
    from: "2024-02-01", to: "2024-03-01", asset: undefined, location: undefined,
  });
  assert.equal(selectFilters({ from: "2025-02-29" }, "2025-03-01", true).success, false);
  assert.equal(selectFilters({ from: "2025-03-02" }, "2025-03-01", true).success, false);
  assert.equal(selectFilters({ location: "bad" }, "2025-03-01", true).success, false);
});

test("CSV quotes multiline fields and prevents formula injection", () => {
  assert.equal(csvCell('Pump, "A"\r\nWarehouse'), '"Pump, ""A""\r\nWarehouse"');
  assert.equal(csvCell("  =SUM(A1)"), "\"'  =SUM(A1)\"");
  assert.equal(csvCell("\tcmd"), "\"'\tcmd\"");
  assert.equal(csvCell("＠command"), "\"'＠command\"");
});

test("report and CSV share metric values, including zero and N/A", () => {
  const model = {
    timezone: "Asia/Jakarta", cutoff: "2026-11-27T17:00:00Z", downtime: 0, availability: null,
    mttr: 12.25, mtbf: null, compliance: 50,
  };
  assert.equal(metricValue(0), "0");
  assert.equal(metricValue(null), "N/A");
  const csv = metricsCsv(model, { from: "2026-11-27", to: "2026-11-27" }, { asset: "=Pump", location: "All locations" });
  for (const row of rows(model)) assert(csv.includes(csvCell(row.name) + "," + csvCell(metricValue(row.value))));
  assert(csv.includes("\"'=Pump\""));
  assert(csv.endsWith("\r\n"));
});
