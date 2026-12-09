import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { primaryLink, secondaryLink } from "../registry-classes";
import { pageSize } from "../registry-data";
import { orderClock } from "../work-orders/data";
import { WorkAction } from "../work-orders/work-action";
import { generateDue } from "./actions";
import { requirePMManager, showDate, workspaceDay, type GenerationRun } from "./data";
import { planFilters } from "./rules";

export const metadata: Metadata = { title: "Preventive maintenance" };
const runPageSize = 5;

function RunResult({ run }: { run: GenerationRun }) {
  return <div role="status" className="mb-4 rounded-md border border-border bg-accent p-4">
    <p className="font-semibold">{run.generated} {run.generated === 1 ? "work order" : "work orders"} generated</p>
    <p className="mt-1 text-muted-foreground">
      {run.already_generated} already generated · {run.remaining} due occurrences remaining
      {run.blocked_plans > 0 && ` · ${run.blocked_plans} due plans blocked by archived assets`}
    </p>
  </div>;
}

export default async function PreventiveMaintenance({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ db, workspaceId, timezone }, query] = await Promise.all([requirePMManager(), searchParams]);
  const filters = planFilters.parse(query);
  const today = workspaceDay(timezone, orderClock());
  let plans = db.from("pm_plans").select("id, title, active, interval_days, next_due_at, assets(name, archived_at)", { count: "exact" })
    .eq("workspace_id", workspaceId).order("next_due_at").order("id");
  if (filters.status !== "all") plans = plans.eq("active", filters.status === "active");
  const offset = (filters.page - 1) * pageSize;
  const runOffset = (filters.history - 1) * runPageSize;
  const [registry, runs, selected] = await Promise.all([
    plans.range(offset, offset + pageSize - 1),
    db.from("pm_generation_runs").select("*", { count: "exact" }).eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false }).order("id").range(runOffset, runOffset + runPageSize - 1),
    filters.run ? db.from("pm_generation_runs").select("*").eq("workspace_id", workspaceId).eq("id", filters.run).maybeSingle() : null,
  ]);

  function href(page: number, history: number, status = filters.status) {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (page !== 1) params.set("page", String(page));
    if (history !== 1) params.set("history", String(history));
    return "/preventive-maintenance" + (params.size ? `?${params}` : "");
  }

  if (registry.error?.code === "PGRST103" && filters.page > 1) redirect(href(1, filters.history));
  if (runs.error?.code === "PGRST103" && filters.history > 1) redirect(href(filters.page, 1) + "#generation-history");
  if (registry.error || runs.error || selected?.error) throw new Error("Could not load preventive maintenance.");

  const displayRunDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Preventive maintenance</h1>
      <Link href="/preventive-maintenance/new" className={primaryLink}>New plan</Link>
    </div>
    <section aria-labelledby="manual-generation" className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
      <div className="min-w-0">
        <h2 id="manual-generation" className="font-semibold">Manual generation</h2>
        <p className="mt-1 text-muted-foreground">Generate scheduled work through {showDate(today)} ({timezone}). Each run processes up to 100 due occurrences.</p>
      </div>
      <WorkAction action={generateDue} label="Generate due orders" />
    </section>
    <nav aria-label="Plan status" className="mb-4 flex flex-wrap gap-2">
      {(["all", "active", "paused"] as const).map(status => <Link className={`${secondaryLink} aria-[current=page]:bg-accent`}
        key={status} href={href(1, filters.history, status)} aria-current={filters.status === status ? "page" : undefined}>
        {status === "all" ? "All plans" : status === "active" ? "Active" : "Paused"}
      </Link>)}
    </nav>
    {registry.data.length ? <section aria-label="Maintenance plans" className="overflow-hidden rounded-lg border border-border bg-card">
      <div role="region" aria-label="Maintenance plan table" tabIndex={0} data-table-scroll className="overflow-x-auto">
        <Table className="min-w-[560px]">
          <TableHeader className="bg-muted"><TableRow>
            {["Plan", "Asset", "Every", "Next due", "Status"].map(label => <TableHead key={label}>{label}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{registry.data.map(plan => <TableRow key={plan.id} className="last:border-b-0">
            <TableCell className="whitespace-normal wrap-anywhere">
              <Link href={`/preventive-maintenance/${plan.id}`} className="font-semibold text-primary hover:underline">{plan.title}</Link>
            </TableCell>
            <TableCell className="whitespace-normal wrap-anywhere">{plan.assets?.name ?? "—"}</TableCell>
            <TableCell className="tabular-nums">{plan.interval_days} {plan.interval_days === 1 ? "day" : "days"}</TableCell>
            <TableCell><time dateTime={plan.next_due_at}>{showDate(plan.next_due_at)}</time></TableCell>
            <TableCell>
              <span>{!plan.active ? "Paused" : plan.assets?.archived_at ? "Asset archived" : "Active"}</span>
              {plan.active && !plan.assets?.archived_at && plan.next_due_at <= today && <span className="ml-2 text-xs font-semibold text-destructive">Due</span>}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <span className="text-xs tabular-nums text-muted-foreground">{offset + 1}–{offset + registry.data.length} of {registry.count ?? 0} plans</span>
        <nav aria-label="Plan pages" className="flex gap-2">
          {filters.page > 1 && <Link className={secondaryLink} href={href(filters.page - 1, filters.history)}>Previous</Link>}
          {offset + registry.data.length < (registry.count ?? 0) && <Link className={secondaryLink} href={href(filters.page + 1, filters.history)}>Next</Link>}
        </nav>
      </div>
    </section> : <p className="rounded-md border border-border bg-card p-4 text-muted-foreground">No maintenance plans match this filter.</p>}
    <section id="generation-history" aria-labelledby="history-title" className="mt-6 rounded-lg border border-border bg-card p-4">
      <h2 id="history-title" className="mb-3 font-semibold">Generation history</h2>
      {selected?.data && <RunResult run={selected.data} />}
      {runs.data.length ? <ol className="divide-y divide-border">
        {runs.data.map(run => <li key={run.id} className="py-2">
          <p className="font-medium"><time dateTime={run.created_at}>{displayRunDate.format(new Date(run.created_at))}</time></p>
          <p className="mt-1 text-xs text-muted-foreground">
            Through {showDate(run.through_date)} · {run.generated} generated · {run.already_generated} already generated · {run.remaining} remaining
            {run.blocked_plans > 0 && ` · ${run.blocked_plans} blocked plans`}
          </p>
        </li>)}
      </ol> : <p className="text-muted-foreground">No manual runs recorded.</p>}
      {(filters.history > 1 || runOffset + runs.data.length < (runs.count ?? 0)) &&
        <nav aria-label="Generation history pages" className="mt-3 flex gap-2">
          {filters.history > 1 && <Link className={secondaryLink} href={href(filters.page, filters.history - 1) + "#generation-history"}>Newer runs</Link>}
          {runOffset + runs.data.length < (runs.count ?? 0) &&
            <Link className={secondaryLink} href={href(filters.page, filters.history + 1) + "#generation-history"}>Earlier runs</Link>}
        </nav>}
    </section>
  </>;
}
