import { cache } from "react";
import { requireWorkspace } from "@/lib/supabase/access";
import { serverSupabase } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Asset = Database["public"]["Tables"]["assets"]["Row"];
export type Location = Database["public"]["Tables"]["locations"]["Row"];

export const registryContext = cache(async () => {
  const workspace = await requireWorkspace();
  const db = await serverSupabase();
  if (!db) throw new Error("Supabase is unavailable.");
  return { db, ...workspace, canManage: workspace.role !== "technician" };
});

export const listLocations = cache(async () => {
  const { db, workspaceId } = await registryContext();
  const locations: (Location & { assets: { count: number }[] })[] = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const { data, error } = await db.from("locations").select("*, assets(count)")
      .eq("workspace_id", workspaceId).is("assets.archived_at", null)
      .order("name").order("id").range(start, start + size - 1);
    if (error) throw new Error("Could not load locations.");
    locations.push(...data);
    if (data.length < size) return locations;
  }
});

export const pageSize = 15;
export const statuses = { operational: "Operational", down: "Down", retired: "Retired" } as const;
export const criticalities = { low: "Low", medium: "Medium", high: "High" } as const;

export const displayDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});
