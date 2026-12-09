"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registryContext } from "./registry-data";
import { assetInput, locationInput, recordId } from "./registry-input";

type RegistryState = { message?: string; fields?: Record<string, string[] | undefined> };

function failure(error: { code: string } | null, kind: "asset" | "location", archive = false): RegistryState {
  if (!error) return { message: "The record is unavailable or has already been archived." };
  if (error.code === "23505") return { fields: { code: ["This code is already in use."] } };
  if (error.code === "23503") {
    return { fields: { [kind === "asset" ? "location_id" : "parent_id"]: ["Choose an active location in this workspace."] } };
  }
  if (error.code === "23514" && kind === "location") {
    return archive
      ? { message: "Move or archive active child locations and assets first." }
      : { fields: { parent_id: ["A location cannot be its own ancestor."] } };
  }
  if (error.code === "40001" || error.code === "40P01") return { message: "The registry changed at the same time. Try again." };
  return { message: "Could not save the change. Check your access and try again." };
}

export async function saveAsset(id: string | null, _state: RegistryState, form: FormData): Promise<RegistryState> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage) return { message: "You do not have permission to manage assets." };
  if (id !== null && !recordId.safeParse(id).success) return failure(null, "asset");
  const parsed = assetInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };

  const { data, error } = await (id === null
    ? db.from("assets").insert({ ...parsed.data, workspace_id: workspaceId })
    : db.from("assets").update(parsed.data).eq("workspace_id", workspaceId).eq("id", id).is("archived_at", null))
    .select("id").maybeSingle();
  if (!data || error) return failure(error, "asset");
  revalidatePath("/assets");
  revalidatePath("/locations");
  redirect(`/assets/${data.id}`);
}

export async function saveLocation(id: string | null, _state: RegistryState, form: FormData): Promise<RegistryState> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage) return { message: "You do not have permission to manage locations." };
  if (id !== null && !recordId.safeParse(id).success) return failure(null, "location");
  const parsed = locationInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };

  const { data, error } = await (id === null
    ? db.from("locations").insert({ ...parsed.data, workspace_id: workspaceId })
    : db.from("locations").update(parsed.data).eq("workspace_id", workspaceId).eq("id", id).is("archived_at", null))
    .select("id").maybeSingle();
  if (!data || error) return failure(error, "location");
  revalidatePath("/assets");
  revalidatePath("/locations");
  redirect("/locations");
}

export async function archiveRecord(kind: "asset" | "location", id: string): Promise<RegistryState> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage) return { message: "You do not have permission to archive records." };
  if ((kind !== "asset" && kind !== "location") || !recordId.safeParse(id).success) return { message: "Invalid record." };
  const { data, error } = await db.from(kind === "asset" ? "assets" : "locations")
    .update({ archived_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId).eq("id", id).is("archived_at", null).select("id").maybeSingle();
  if (!data || error) return failure(error, kind, true);
  revalidatePath("/assets");
  revalidatePath("/locations");
  redirect(kind === "asset" ? `/assets/${id}` : "/locations");
}
