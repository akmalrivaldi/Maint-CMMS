import { z } from "zod";

const date = z.iso.date().refine(value => value >= "0001-01-01");
const uuid = z.uuid();
const selections = z.object({ from: date, to: date, asset: uuid.optional(), location: uuid.optional() })
  .refine(value => value.from <= value.to, "The start date must be on or before the end date.");

export type ReportFilters = z.infer<typeof selections>;
export function selectFilters(values: Record<string, unknown>, today: string, detailed: boolean) {
  const start = new Date(today + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - 29);
  return selections.safeParse({
    from: values.from ?? start.toISOString().slice(0, 10), to: values.to ?? today,
    ...(detailed ? { asset: values.asset || undefined, location: values.location || undefined } : {}),
  });
}

export function filterQuery(filters: ReportFilters) {
  const query = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.asset) query.set("asset", filters.asset);
  if (filters.location) query.set("location", filters.location);
  return query;
}

const count = z.number().int().nonnegative();
const metric = z.number().finite().nullable();
const status = z.enum(["open", "in_progress", "on_hold", "review", "completed", "cancelled"]);
export const metricsSchema = z.object({
  timezone: z.string(), asOf: z.string(), cutoff: z.string(), open: count, overdue: count,
  statuses: z.partialRecord(status, count),
  overdueOrders: z.array(z.object({
    id: uuid, code: z.string(), title: z.string(), asset_name: z.string(), due_at: z.string(), status,
  })),
  activity: z.array(z.object({ from: date, to: date, created: count, completed: count })),
  pmDue: count.nullable(), pmOnTime: count.nullable(), pmMissingDue: count.nullable(),
  compliance: metric, repairSample: count.nullable(), mttr: metric, mtbf: metric,
  downtime: metric, availability: metric, observedAssets: count.nullable(), coveredAssets: count.nullable(),
});
export type Metrics = z.infer<typeof metricsSchema>;

const numberFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2, useGrouping: false });
export const metricValue = (value: number | null) => value === null ? "N/A" : numberFormat.format(value);
export function rows(metrics: Metrics) {
  return [
    { name: "Recorded downtime", value: metrics.downtime, unit: "hours",
      definition: "Recorded downtime intervals clipped to the period and merged per asset. Open events end at the report cutoff." },
    { name: "Calendar availability", value: metrics.availability, unit: "%",
      definition: "Calendar hours minus merged downtime, divided by calendar hours. Requires complete confirmed coverage for the selected asset lifetimes in the period." },
    { name: "Mean time to repair (MTTR)", value: metrics.mttr, unit: "hours",
      definition: "Mean elapsed time from start to completion for corrective orders completed in the period. This repair-cycle proxy includes time on hold." },
    { name: "Mean time between failures (MTBF)", value: metrics.mtbf, unit: "hours",
      definition: "Known operating hours divided by recorded failures. Operating hours are unavailable." },
    { name: "PM compliance", value: metrics.compliance, unit: "%",
      definition: "On-time completions divided by generated PM occurrences scheduled in the period and due by the cutoff. Future due dates are excluded." },
  ];
}

export function csvCell(value: string) {
  const guarded = /^(?:[\t\n\r]|\s*[=+\-@＝＋－＠])/u.test(value) ? "'" + value : value;
  return '"' + guarded.replaceAll('"', '""') + '"';
}

export function metricsCsv(metrics: Metrics, filters: ReportFilters, scope: { asset: string; location: string }) {
  const header = ["Metric", "Value", "Unit", "Definition", "From", "Through", "Timezone", "Asset", "Location", "Cutoff (UTC)"];
  return [header, ...rows(metrics).map(row => [
    row.name, metricValue(row.value), row.unit, row.definition, filters.from, filters.to,
    metrics.timezone, scope.asset, scope.location, new Date(metrics.cutoff).toISOString(),
  ])].map(line => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
