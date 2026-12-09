import { cache } from "react";
import { registryContext } from "../registry-data";
import type { Database } from "@/lib/supabase/database.types";

export type WorkOrder = Database["public"]["Tables"]["work_orders"]["Row"];
const size = 500;

export const listTechnicians = cache(async () => {
  const { db, workspaceId } = await registryContext();
  const technicians: { user_id: string; active: boolean; profiles: { display_name: string } | null }[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await db.from("memberships").select("user_id, active, profiles(display_name)")
      .eq("workspace_id", workspaceId).eq("role", "technician").order("user_id").range(start, start + size - 1);
    if (error) throw new Error("Could not load technicians.");
    technicians.push(...data);
    if (data.length < size) return technicians.sort((a, b) =>
      (a.profiles?.display_name ?? "").localeCompare(b.profiles?.display_name ?? ""));
  }
});

export const listOrderAssets = cache(async () => {
  const { db, workspaceId } = await registryContext();
  const options: { id: string; name: string; code: string; archived_at: string | null }[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await db.from("assets").select("id, name, code, archived_at")
      .eq("workspace_id", workspaceId).order("code").order("id").range(start, start + size - 1);
    if (error) throw new Error("Could not load work order assets.");
    options.push(...data);
    if (data.length < size) return options;
  }
});

export const orderDateTime = (timezone: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: timezone,
});

export function dateInput(value: string | null | undefined, timezone: string) {
  if (!value) return "";
  const format = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23", timeZone: timezone,
  });
  const { year, month, day, hour, minute } = Object.fromEntries(format.formatToParts(new Date(value))
    .map(({ type, value: part }) => [type, part]));
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export const orderClock = cache(() => Date.now());
