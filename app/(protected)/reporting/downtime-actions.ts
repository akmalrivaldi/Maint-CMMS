"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { registryContext } from "../registry-data";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
const id = z.uuid();
const localTime = z.iso.datetime({ local: true, precision: -1 }).refine(value => !value.endsWith("Z"), "Enter a local date and time.");
const period = z.object({ began: localTime, finished: z.union([z.literal(""), localTime]) });
const downtimeInput = period.extend({
  explanation: z.string().trim().min(1, "Enter a downtime reason.").max(500),
  linked_order: z.union([z.literal(""), id]),
});

function failure(error: { code: string; message: string }): State {
  if (error.code === "23514" || error.code === "23503") return { message: error.message };
  if (error.code === "42501") return { message: "You do not have permission to make this change." };
  return { message: "Could not save downtime. Check the asset records before retrying." };
}

function saved(asset: string) {
  revalidatePath("/overview");
  revalidatePath("/reports");
  revalidatePath(`/assets/${asset}`);
  revalidatePath(`/assets/${asset}/downtime`);
  redirect(`/assets/${asset}/downtime`);
}

export async function addDowntime(asset: string, coverage: boolean, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  if (!canManage || !id.safeParse(asset).success || typeof coverage !== "boolean") return { message: "You cannot record downtime." };
  const values = Object.fromEntries(form);
  const interval = period.safeParse(values);
  if (!interval.success) return { fields: z.flattenError(interval.error).fieldErrors };
  if (coverage && !interval.data.finished) return { fields: { finished: ["Enter a tracking end time."] } };
  const details = coverage ? null : downtimeInput.safeParse(values);
  if (details && !details.success) return { fields: z.flattenError(details.error).fieldErrors };

  const { error } = await db.rpc("record_downtime", {
    target_workspace: workspaceId, target_asset: asset, began: interval.data.began, confirm_coverage: coverage,
    ...(interval.data.finished ? { finished: interval.data.finished } : {}),
    ...(details?.data ? { explanation: details.data.explanation } : {}),
    ...(details?.data?.linked_order ? { linked_order: details.data.linked_order } : {}),
  });
  if (error) return failure(error);
  saved(asset);
  return {};
}

export async function endDowntime(asset: string, event: string, _state: State, form: FormData): Promise<State> {
  const { db, workspaceId, canManage } = await registryContext();
  const end = localTime.safeParse(form.get("finished"));
  if (!canManage || !id.safeParse(asset).success || !id.safeParse(event).success) return { message: "You cannot close downtime." };
  if (!end.success) return { fields: { finished: ["Enter a local end date and time."] } };
  const { error } = await db.rpc("close_downtime", {
    target_workspace: workspaceId, target_asset: asset, target_event: event, finished: end.data,
  });
  if (error) return failure(error);
  saved(asset);
  return {};
}
