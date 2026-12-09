"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registryContext } from "../registry-data";
import { addMemberInput, changeMemberInput, displayName, workspaceInput } from "./rules";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
function failed(error: { code: string; message: string }): State {
  if (error.code === "42501") return { message: "You do not have permission to make this change." };
  if (error.code === "23514" || error.code === "23505") return { message: error.message };
  if (error.code === "40001" || error.code === "40P01") return { message: "The workspace changed. Reload and try again." };
  return { message: "Could not save the change. Try again." };
}
function saved(route: string): never {
  revalidatePath("/", "layout");
  redirect(route);
}

export async function addMember(_state: State, form: FormData): Promise<State> {
  const { db, role, workspaceId } = await registryContext();
  if (role !== "admin") return { message: "Only workspace admins can add members." };
  const input = addMemberInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { fields: z.flattenError(input.error).fieldErrors };
  const { email, initial_name, role: next_role } = input.data;
  const { error } = await db.rpc("add_existing_workspace_member", { target_workspace: workspaceId, account_email: email, initial_name, next_role });
  if (error) return failed(error);
  return saved("/team");
}

export async function saveMembership(member: string, expected: number, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, role } = await registryContext();
  if (role !== "admin" || !z.uuid().safeParse(member).success || !z.number().int().nonnegative().max(2147483647).safeParse(expected).success) {
    return { message: "Only workspace admins can edit membership." };
  }
  const input = changeMemberInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { fields: z.flattenError(input.error).fieldErrors };
  const { error } = await db.rpc("change_workspace_member", {
    target_workspace: workspaceId, target_member: member, next_role: input.data.role, next_active: input.data.status, expected,
  });
  if (error) return failed(error);
  return saved("/team");
}

export async function saveProfile(_state: State, form: FormData): Promise<State> {
  const { db, workspaceId } = await registryContext();
  const input = displayName.safeParse(form.get("display_name"));
  if (!input.success) return { fields: { display_name: ["Enter a display name of up to 120 characters."] } };
  const { error } = await db.rpc("save_profile_name", { target_workspace: workspaceId, new_name: input.data });
  if (error) return failed(error);
  return saved("/settings?saved=profile");
}

export async function saveWorkspace(_state: State, form: FormData): Promise<State> {
  const { db, workspaceId, role } = await registryContext();
  if (role !== "admin") return { message: "Only workspace admins can edit settings." };
  const input = workspaceInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { fields: z.flattenError(input.error).fieldErrors };
  const { error } = await db.rpc("save_workspace_settings", {
    target_workspace: workspaceId, new_name: input.data.name, new_timezone: input.data.timezone,
  });
  if (error) return failed(error);
  return saved("/settings?saved=workspace");
}
