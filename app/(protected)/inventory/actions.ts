"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { registryContext } from "../registry-data";
import { movementInput, movementKind, partInput } from "./rules";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
const id = z.uuid();

function failure(error: { code: string; message: string }): State {
  if (error.code === "42501") return { message: "You do not have permission to make this change." };
  if (error.code === "40001" || error.code === "40P01") return { message: "Stock changed during this operation. Try again." };
  if (error.code === "23503") return { fields: { part_id: ["Choose an active part in this workspace."] } };
  if (error.code === "23514" || error.code === "23505") return { message: error.message };
  return { message: "Could not confirm the change. Check the movement ledger before submitting again." };
}

export async function savePart(target: string | null, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage || (target !== null && !id.safeParse(target).success)) return { message: "You cannot save this part." };
  const parsed = partInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };
  const { data, error } = await db.rpc("save_inventory_part", { target_workspace: workspaceId, details: parsed.data, ...(target ? { target } : {}) });
  if (error) return error.code === "23505" ? { fields: { code: ["This part code is already in use."] } } : failure(error);
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${data}`);
  redirect(`/inventory/${data}`);
}

export async function archivePart(target: string): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage || !id.safeParse(target).success) return { message: "You cannot archive this part." };
  const { error } = await db.rpc("archive_inventory_part", { target_workspace: workspaceId, target });
  if (error) return failure(error);
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${target}`);
  redirect(`/inventory/${target}`);
}

export async function moveStock(kind: string, requestKey: string, order: string | null, part: string | null, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  const operation = movementKind.safeParse(kind);
  if (!operation.success || !id.safeParse(requestKey).success || (order !== null && !id.safeParse(order).success)) {
    return { message: "Invalid movement request." };
  }
  if (!canManage && (kind !== "issue" || order === null)) return { message: "You cannot record this movement." };
  const parsed = movementInput(operation.data).safeParse({
    ...Object.fromEntries(form), part_id: part ?? form.get("part_id"),
  });
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };

  const { error } = await db.rpc("record_stock_movement", {
    target_workspace: workspaceId, target_part: parsed.data.part_id, movement_kind: operation.data,
    quantity_text: parsed.data.quantity, movement_reason: parsed.data.reason, request_key: requestKey,
    ...(order ? { target_order: order } : {}),
  });
  if (error) {
    if (error.code === "23503" && part !== null) return { message: "This part is unavailable." };
    return failure(error);
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${parsed.data.part_id}`);
  if (order) revalidatePath(`/work-orders/${order}`);
  redirect(order ? `/work-orders/${order}#parts-usage` : `/inventory/${parsed.data.part_id}#movement-ledger`);
}
