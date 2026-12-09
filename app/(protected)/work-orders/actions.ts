"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { registryContext } from "../registry-data";
import { dateInput } from "./data";
import { checklistLabel, id, nextStatus, orderInput, reasonInput, revision } from "./rules";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
type ErrorDetails = { code: string; message: string };

function failure(error: ErrorDetails): State {
  if (error.code === "40001" || error.code === "40P01") return { message: "This work order changed. Reload the page before trying again." };
  if (error.code === "23505") return { fields: { code: ["This code is already in use."] } };
  if (error.code === "23503" && error.message.startsWith("Choose an active asset")) return { fields: { asset_id: [error.message] } };
  if (error.code === "23503" && error.message.startsWith("Choose an active technician")) return { fields: { assignee_id: [error.message] } };
  if (error.code === "23514") return { message: error.message };
  if (error.code === "42501") return { message: "You do not have permission to make this change." };
  return { message: "Could not save the work order change. Try again." };
}

function finished(target: string) {
  revalidatePath("/work-orders");
  revalidatePath(`/work-orders/${target}`);
  revalidatePath("/assets/[id]", "page");
  redirect(`/work-orders/${target}`);
}

export async function saveOrder(target: string | null, expected: number, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage, timezone } = await registryContext();
  if (!canManage) return { message: "Only workspace managers can save work orders." };
  const input = orderInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { fields: z.flattenError(input.error).fieldErrors };
  if (target !== null && (!id.safeParse(target).success || !revision.safeParse(expected).success)) return { message: "Invalid work order." };

  let dueAt: string | null = null;
  if (input.data.due_at) {
    if (target) {
      const current = await db.from("work_orders").select("due_at").eq("workspace_id", workspaceId)
        .eq("id", target).eq("revision", expected).maybeSingle();
      if (current.error) return failure(current.error);
      if (current.data?.due_at && dateInput(current.data.due_at, timezone) === input.data.due_at) dueAt = current.data.due_at;
    }
    if (!dueAt) {
      const converted = await db.rpc("workspace_local_time", { target_workspace: workspaceId, local_value: input.data.due_at });
      if (converted.error) return converted.error.code === "23514" ? { fields: { due_at: [converted.error.message] } } : failure(converted.error);
      dueAt = converted.data;
    }
  }

  const { data, error } = await db.rpc("save_work_order", {
    target_workspace: workspaceId, details: { ...input.data, due_at: dueAt },
    ...(target ? { target, expected } : {}),
  });
  if (error) return failure(error);
  finished(data);
  return {};
}

export async function changeStatus(target: string, expected: number, status: string, _state: State, form: FormData): Promise<State> {
  const { db } = await registryContext();
  const next = nextStatus.safeParse(status);
  const reason = reasonInput.safeParse(form.get("reason") ?? "");
  if (!id.safeParse(target).success || !revision.safeParse(expected).success || !next.success || !reason.success) return { message: "Invalid transition or reason." };
  if (next.data === "cancelled" && !reason.data) return { message: "Enter a cancellation reason." };
  const { error } = await db.rpc("transition_work_order", {
    target, expected, next_status: next.data, ...(reason.data ? { reason: reason.data } : {}),
  });
  if (error) return failure(error);
  finished(target);
  return {};
}

export async function addChecklist(target: string, expected: number, _state: State, form: FormData): Promise<State> {
  const { db, canManage } = await registryContext();
  const label = checklistLabel.safeParse(form.get("label"));
  if (!canManage || !id.safeParse(target).success || !revision.safeParse(expected).success) return { message: "You cannot add checklist items." };
  if (!label.success) return { message: "Enter a checklist label of up to 160 characters." };
  const { error } = await db.rpc("add_work_order_checklist", { target, expected, item_label: label.data, is_required: form.get("required") === "on" });
  if (error) return failure(error);
  finished(target);
  return {};
}

export async function setChecklist(target: string, expected: number, item: string, done: boolean): Promise<State> {
  const { db } = await registryContext();
  if (!id.safeParse(target).success || !id.safeParse(item).success || !revision.safeParse(expected).success || typeof done !== "boolean") {
    return { message: "Invalid checklist item." };
  }
  const { error } = await db.rpc("set_work_order_checklist", { target, expected, checklist_item: item, done });
  if (error) return failure(error);
  finished(target);
  return {};
}
