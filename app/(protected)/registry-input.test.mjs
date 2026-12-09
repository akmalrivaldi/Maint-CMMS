import assert from "node:assert/strict";
import { test } from "node:test";
import { assetFilters, assetInput, locationInput } from "./registry-input.ts";

const asset = {
  code: " PU-1 ", name: " Pump ", location_id: "00000000-0000-4000-8000-000000000001",
  criticality: "medium", status: "operational", commissioned_at: "2024-02-29",
  model: "", serial: " SN-1 ",
};

test("asset data normalizes empty and padded fields and ignores supplied workspace IDs", () => {
  assert.deepEqual(assetInput.parse({ ...asset, workspace_id: "untrusted" }), {
    ...asset, code: "PU-1", name: "Pump", model: null, serial: "SN-1",
  });
});

test("asset validation rejects invalid location, calendar date, and status", () => {
  for (const fields of [{ location_id: "bad" }, { commissioned_at: "2026-02-29" }, { status: "unknown" }]) {
    assert.equal(assetInput.safeParse({ ...asset, ...fields }).success, false);
  }
});

test("location root and filter input are handled safely", () => {
  assert.equal(locationInput.parse({ code: "UT", name: "Utilities", parent_id: "" }).parent_id, null);
  assert.equal(locationInput.safeParse({ code: "UT", name: "Utilities", parent_id: "bad" }).success, false);
  assert.equal(assetFilters.parse({ page: "-1", status: "wrong", q: ["in", "valid"] }).page, 1);
  assert.equal(assetFilters.parse({ page: "2" }).page, 2);
  assert.equal(assetFilters.parse({ location: "wrong" }).location, undefined);
});
