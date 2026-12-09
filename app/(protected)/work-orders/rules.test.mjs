import assert from "node:assert/strict";
import { test } from "node:test";
import { availableTransitions, isOverdue, orderInput } from "./rules.ts";

test("transition controls distinguish assigned technicians and managers", () => {
  assert.deepEqual(availableTransitions("open", "technician", true).map(x => x.status), ["in_progress"]);
  assert.deepEqual(availableTransitions("in_progress", "technician", false), []);
  assert.deepEqual(availableTransitions("review", "supervisor", false).map(x => x.status), ["completed", "in_progress", "cancelled"]);
  assert.deepEqual(availableTransitions("review", "technician", true), []);
  assert.deepEqual(availableTransitions("completed", "admin", true), []);
  assert.deepEqual(availableTransitions("cancelled", "supervisor", false), []);
});

test("the workspace date is validated before conversion and terminal orders are never overdue", () => {
  const input = { code: "WO-1", title: "Inspect", description: "", asset_id: "00000000-0000-4000-8000-000000000001",
    assignee_id: "", type: "inspection", priority: "low", due_at: "2026-11-27T09:30" };
  const { due_at } = orderInput.parse(input);
  assert.equal(due_at, "2026-11-27T09:30");
  assert.equal(orderInput.safeParse({ ...input, due_at: "2026-11-27T09:30Z" }).success, false);
  assert.equal(isOverdue("open", due_at, Date.parse(due_at) + 1), true);
  assert.equal(isOverdue("completed", due_at, Date.parse(due_at) + 1), false);
  assert.equal(isOverdue("open", null, Date.now()), false);
});
