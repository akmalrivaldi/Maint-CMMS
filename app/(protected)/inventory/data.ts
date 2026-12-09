import { randomUUID } from "node:crypto";
import { registryContext } from "../registry-data";

export function newMovementKey() {
  return randomUUID();
}

export const partFields = "id, code, name, unit, quantity:on_hand::text, reorder:reorder_point::text, low_stock, archived_at" as const;
export const movementFields = "id, kind, quantity:delta::text, balance:balance_after::text, reason, created_at, work_order_id, parts(id, code, name, unit), work_orders(code)" as const;

export async function issueOptions() {
  const { db, workspaceId } = await registryContext();
  const choices: { value: string; label: string }[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await db.from("parts").select("id, code, name, unit, quantity:on_hand::text")
      .eq("workspace_id", workspaceId).is("archived_at", null).gt("on_hand", 0)
      .order("code").order("id").range(start, start + 499);
    if (error) throw new Error("Could not load active stock.");
    choices.push(...data.map(part => ({
      value: part.id, label: `${part.name} (${part.code}) · ${part.quantity} ${part.unit} available`,
    })));
    if (data.length < 500) return choices;
  }
}
