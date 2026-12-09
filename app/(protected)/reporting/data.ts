import { z } from "zod";
import { registryContext } from "../registry-data";
import { orderClock } from "../work-orders/data";
import { workspaceDay } from "../preventive-maintenance/data";
import { metricsSchema, selectFilters, type ReportFilters } from "./metrics";

export async function getMetrics(values: Record<string, unknown>, detailed: boolean, exportSnapshot?: unknown) {
  const { db, workspaceId, timezone, canManage } = await registryContext();
  if (detailed && !canManage) return { error: "forbidden" } as const;
  const today = workspaceDay(timezone, orderClock());
  const parsed = selectFilters(values, today, detailed);
  if (!parsed.success) return { error: "Choose valid dates and filters. The start date must be on or before the end date." } as const;

  const snapshot = z.iso.datetime({ offset: true }).optional().safeParse(exportSnapshot);
  if (!snapshot.success) return { error: "Invalid report cutoff." } as const;
  const filters = parsed.data;
  const { data, error } = await db.rpc("operational_metrics", {
    target_workspace: workspaceId, from_day: filters.from, to_day: filters.to,
    ...(filters.asset ? { target_asset: filters.asset } : {}),
    ...(snapshot.data ? { snapshot_at: snapshot.data } : {}),
    ...(filters.location ? { target_location: filters.location } : {}),
  });
  if (error?.code === "22023") return { error: "The selected asset or location is unavailable in this workspace." } as const;
  if (error?.code === "42501") return { error: "forbidden" } as const;
  if (error) throw new Error("Could not load operational metrics.");
  return { metrics: metricsSchema.parse(data), filters };
}

export async function getScope(filters: ReportFilters) {
  const { db, workspaceId } = await registryContext();
  const [asset, location] = await Promise.all([
    filters.asset ? db.from("assets").select("name,code").eq("workspace_id", workspaceId).eq("id", filters.asset).maybeSingle() : null,
    filters.location ? db.from("locations").select("name,code").eq("workspace_id", workspaceId).eq("id", filters.location).maybeSingle() : null,
  ]);
  if (asset?.error || location?.error) throw new Error("Could not load report filters.");
  return {
    asset: asset?.data ? `${asset.data.name} (${asset.data.code})` : "All assets",
    location: location?.data ? `${location.data.name} (${location.data.code})` : "All locations",
  };
}

export const reportDay = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
export function localDateLabel(day: string) {
  return reportDay.format(new Date(day + "T00:00:00Z"));
}

export function localTimeLabel(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: timezone })
    .format(new Date(value));
}
