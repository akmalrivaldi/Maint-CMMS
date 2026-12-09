"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registryContext } from "../registry-data";
import { planInput } from "./rules";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
const revision = z.number().int().min(0).max(2147483647);

function failure(error: { code: string; message: string }): State {
  if (error.code === "42501") return { message: "You do not have permission to make this change." };
  if (error.code === "40001" || error.code === "40P01") return { message: "The schedule changed. Reload the page and try again." };
  if (error.code === "23503" && error.message.startsWith("Choose an active asset")) return { fields: { asset_id: [error.message] } };
  if (error.code === "23503" && error.message.startsWith("Choose an active technician")) return { fields: { assignee_id: [error.message] } };
  if (error.code === "23514") return { message: error.message };
  return { message: "Could not save the preventive maintenance change. Try again." };
}

export async function savePlan(target: string | null, expected: number, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage) return { message: "Only workspace managers can save plans." };
  if (target && (!z.uuid().safeParse(target).success || !revision.safeParse(expected).success)) return { message: "Invalid plan." };

  const input = planInput.safeParse(Object.fromEntries(form));
  if (!input.success) {
    const fields = z.flattenError(input.error).fieldErrors;
    if (fields.checklist_template) fields.checklist_template = ["Use up to 100 checklist items of 160 characters each."];
    return { fields };
  }
  const { data, error } = await db.rpc("save_pm_plan", {
    target_workspace: workspaceId, details: input.data, ...(target ? { target, expected } : {}),
  });
  if (error) return failure(error);
  revalidatePath("/preventive-maintenance");
  revalidatePath(`/preventive-maintenance/${data}`);
  redirect(`/preventive-maintenance/${data}`);
}

export async function generateDue(): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage) return { message: "Only workspace managers can generate work orders." };
  const { data, error } = await db.rpc("generate_due_pm", { target_workspace: workspaceId });
  if (error) {
    if (error.code === "40001" || error.code === "40P01" || error.code === "42501") return failure(error);
    return { message: "Generation failed. No work orders or schedules were changed. Check the plan details before trying again." };
  }
  revalidatePath("/preventive-maintenance");
  revalidatePath("/preventive-maintenance/[id]", "page");
  revalidatePath("/work-orders");
  revalidatePath("/assets/[id]", "page");
  redirect(`/preventive-maintenance?run=${data}#generation-history`);
}
