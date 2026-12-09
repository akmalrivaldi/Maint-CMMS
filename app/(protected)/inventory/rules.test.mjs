import assert from "node:assert/strict";
import { test } from "node:test";
import { movementInput, partInput } from "./rules.ts";

const part_id = "00000000-0000-4000-8000-000000000001";

test("inventory validation preserves decimal input without floating-point conversion", () => {
  const precise = "12345678901234567890.123456789";
  const parsed = movementInput("receive").parse({ part_id, quantity: precise, reason: " Delivery " });
  assert.deepEqual(parsed, { part_id, quantity: precise, reason: "Delivery" });
  assert.equal(partInput.parse({ code: " P1 ", name: "Seal", unit: "each", reorder_point: "0.25" }).reorder_point, "0.25");
});

test("receipt and issue are positive while adjustments may be signed", () => {
  for (const quantity of ["0", "0.000", "-0.1", "NaN", "1e3", "1,2"]) {
    assert.equal(movementInput("issue").safeParse({ part_id, quantity, reason: "Order" }).success, false);
  }
  assert.equal(movementInput("adjust").parse({ part_id, quantity: " -0.1 ", reason: "Count" }).quantity, "-0.1");
  assert.equal(movementInput("adjust").safeParse({ part_id, quantity: "1", reason: " " }).success, false);
});
