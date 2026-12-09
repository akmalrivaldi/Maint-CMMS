import assert from "node:assert/strict";
import { test } from "node:test";
import { planInput, writeChecklist } from "./rules.ts";

const input = {
  title: "Inspect pump", asset_id: "00000000-0000-4000-8000-000000000001", assignee_id: "",
  interval_days: "14", next_due_at: "2024-02-29", active: "active",
  checklist_template: "! Inspect seal\r\n\r\n- Wipe housing\nRecord pressure",
};

test("plan input normalizes interval and checklist without changing the scheduled date", () => {
  const plan = planInput.parse(input);
  assert.equal(plan.interval_days, 14);
  assert.equal(plan.next_due_at, "2024-02-29");
  assert.equal(plan.assignee_id, null);
  assert.deepEqual(plan.checklist_template, [
    { label: "Inspect seal", required: true },
    { label: "Wipe housing", required: false },
    { label: "Record pressure", required: false },
  ]);
  assert.deepEqual(planInput.parse({ ...input, checklist_template: writeChecklist(plan.checklist_template) }).checklist_template, plan.checklist_template);
});

test("plan input rejects invalid dates, fractional intervals and oversized checklists", () => {
  for (const change of [
    { next_due_at: "2025-02-29" }, { interval_days: "1.5" }, { interval_days: "0" }, { interval_days: "3651" },
    { checklist_template: "x".repeat(161) }, { checklist_template: Array(101).fill("Inspect").join("\n") },
  ]) {
    assert.equal(planInput.safeParse({ ...input, ...change }).success, false);
  }
});
