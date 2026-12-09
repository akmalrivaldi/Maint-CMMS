import assert from "node:assert/strict";
import { test } from "node:test";
import { addMemberInput, changeMemberInput, workspaceInput } from "./rules.ts";

test("existing member input normalizes email and rejects unknown roles", () => {
  assert.equal(addMemberInput.parse({ email: " Existing@Example.com ", initial_name: "", role: "technician" }).email, "existing@example.com");
  assert.equal(addMemberInput.safeParse({ email: "existing@example.com", initial_name: "", role: "owner" }).success, false);
  assert.equal(changeMemberInput.parse({ role: "admin", status: "inactive" }).status, false);
  assert.equal(changeMemberInput.safeParse({ role: "admin", status: "yes" }).success, false);
});

test("workspace input allows supported timezones only", () => {
  assert.deepEqual(workspaceInput.parse({ name: " Plant ", timezone: "UTC" }), { name: "Plant", timezone: "UTC" });
  assert.equal(workspaceInput.safeParse({ name: "Plant", timezone: "Invalid/Timezone" }).success, false);
});
