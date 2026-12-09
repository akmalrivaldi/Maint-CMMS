import { notFound } from "next/navigation";
import { registryContext } from "../registry-data";
import type { Database } from "@/lib/supabase/database.types";

export type Plan = Database["public"]["Tables"]["pm_plans"]["Row"];
export type GenerationRun = Database["public"]["Tables"]["pm_generation_runs"]["Row"];

export async function requirePMManager() {
  const context = await registryContext();
  if (!context.canManage) notFound();
  return context;
}

const calendarDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
export function showDate(day: string) {
  return calendarDate.format(new Date(day + "T00:00:00Z"));
}

export function workspaceDay(timezone: string, now: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: timezone,
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}
