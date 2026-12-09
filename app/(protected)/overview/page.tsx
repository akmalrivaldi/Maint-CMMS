import type { Metadata } from "next";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { registryContext } from "../registry-data";
import { secondaryLink } from "../registry-classes";
import { StatusBadge } from "../work-orders/status-badge";
import { statusLabels } from "../work-orders/rules";
import { getMetrics, localDateLabel, localTimeLabel } from "../reporting/data";
import { PeriodFilters } from "../reporting/filters";
import { filterQuery, metricValue, type Metrics } from "../reporting/metrics";

export const metadata: Metadata = { title: "Overview" };

function Activity({ activity }: Pick<Metrics, "activity">) {
  const created = activity.reduce((sum, row) => sum + row.created, 0);
  const completed = activity.reduce((sum, row) => sum + row.completed, 0);
  const max = Math.max(1, ...activity.flatMap(row => [row.created, row.completed]));
  return <section aria-labelledby="activity-title" className="min-w-0 rounded-lg border border-border bg-card p-4">
    <h2 id="activity-title" className="font-semibold">Work order activity</h2>
    <p className="mt-1 text-xs text-muted-foreground">{created} created · {completed} completed in the selected period</p>
    {created + completed === 0 ? <p className="mt-4 text-muted-foreground">No work order activity in this period.</p> : <>
      <div aria-hidden="true" className="mt-3 ml-28 flex justify-between text-xs text-muted-foreground">
        <span>0</span><span>{max} orders per bucket</span>
      </div>
      <ol className="mt-1 space-y-2">
        {activity.map(row => {
          const dateLabel = row.from === row.to ? localDateLabel(row.from) : localDateLabel(row.from) + " – " + localDateLabel(row.to);
          return <li key={row.from} className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-2">
            <span title={dateLabel} className="text-xs text-muted-foreground">{row.from.slice(5)}{row.from !== row.to ? "–" + row.to.slice(5) : ""}</span>
            <div className="grid gap-1 text-xs">
              <div className="flex items-center gap-1.5"><span className="sr-only">Created</span>
                <div aria-hidden="true" className="min-w-0 flex-1 border-l border-border bg-muted">
                  <div className="h-1.5 bg-primary" style={{ width: `${100 * row.created / max}%` }} />
                </div><span className="w-6 text-right tabular-nums">{row.created}</span>
              </div>
              <div className="flex items-center gap-1.5"><span className="sr-only">Completed</span>
                <div aria-hidden="true" className="min-w-0 flex-1 border-l border-border bg-muted">
                  <div className="h-1.5 bg-slate-500" style={{ width: `${100 * row.completed / max}%` }} />
                </div><span className="w-6 text-right tabular-nums">{row.completed}</span>
              </div>
            </div>
          </li>;
        })}
      </ol>
      <p className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span><span aria-hidden="true" className="mr-1 inline-block size-2 bg-primary" />Created (top)</span>
        <span><span aria-hidden="true" className="mr-1 inline-block size-2 bg-slate-500" />Completed (bottom)</span>
        <span>Dates shown as month–day</span>
      </p>
    </>}
  </section>;
}

function Distribution({ statuses }: Pick<Metrics, "statuses">) {
  const values = Object.entries(statusLabels).map(([key, label]) => ({
    label, count: statuses[key as keyof typeof statuses] ?? 0,
  }));
  const total = values.reduce((sum, row) => sum + row.count, 0);
  return <section aria-labelledby="distribution-title" className="min-w-0 rounded-lg border border-border bg-card p-4">
    <h2 id="distribution-title" className="font-semibold">Current status distribution</h2>
    <p className="mt-1 text-xs text-muted-foreground">{total} visible work orders across all dates</p>
    {total > 0 ? <>
      <div aria-hidden="true" className="mt-3 flex justify-between text-xs text-muted-foreground"><span>0%</span><span>100% of orders</span></div>
      <ul className="mt-1 space-y-3">
        {values.map(row => <li key={row.label}>
          <p className="mb-1 flex justify-between gap-2 text-xs"><span>{row.label}</span><span className="tabular-nums">{row.count}</span></p>
          <div aria-hidden="true" className="h-1.5 rounded-sm bg-muted"><div className="h-full rounded-sm bg-primary"
            style={{ width: `${100 * row.count / total}%` }} /></div>
        </li>)}
      </ul>
    </> : <p className="mt-4 text-muted-foreground">No work orders to summarize.</p>}
  </section>;
}

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { canManage } = await registryContext();
  const params = await searchParams;
  const report = await getMetrics(params, false);
  if (!report.metrics) return <>
    <h1 className="mb-4 text-2xl font-semibold tracking-tight">Overview</h1>
    <PeriodFilters route="/overview" />
    <p role="alert" className="text-destructive">{report.error}</p>
  </>;
  const { filters, metrics } = report;
  const percent = (n: number | null) => n === null ? "N/A" : metricValue(n) + "%";
  const cards = [
    ["Open work orders", String(metrics.open), "Current · All nonterminal orders"],
    ["Overdue work orders", String(metrics.overdue), "Current · Open and past due"],
    ["PM compliance", percent(metrics.compliance), canManage ? "Period · Generated PM only" : "Period · Manager report"],
    ["Calendar availability", percent(metrics.availability), canManage ? "Period · Requires confirmed coverage" : "Period · Manager report"],
  ];

  return <>
    {params.session === "signout-error" && <p role="alert" className="mb-4 text-destructive">Sign-out failed. Try again.</p>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      {canManage && <Link href={`/reports?${filterQuery(filters)}`} className={secondaryLink}>View reports</Link>}
    </div>
    <PeriodFilters route="/overview" filters={filters} />
    <p className="mb-3 text-xs text-muted-foreground">
      Period {localDateLabel(filters.from)} – {localDateLabel(filters.to)} · {metrics.timezone}
      {!canManage && " · Work order activity is limited to your assignments"}
    </p>
    <dl className="grid grid-cols-2 divide-border overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-4">
      {cards.map(([label, value, scope]) => <div key={label} className="min-w-0 border-b border-r border-border p-4">
        <dt className="text-xs font-semibold">{label}</dt>
        <dd className="mt-1 text-[28px] leading-none font-semibold tabular-nums">{value}</dd>
        <dd className="mt-2 text-xs text-muted-foreground">{scope}</dd>
      </div>)}
    </dl>
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Activity activity={metrics.activity} />
      <Distribution statuses={metrics.statuses} />
    </div>
    <section aria-labelledby="overdue-title" className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
        <div><h2 id="overdue-title" className="font-semibold">Overdue work orders</h2>
          <p className="mt-1 text-xs text-muted-foreground">Current · Earliest due first{metrics.overdue > 8 && " · First 8 shown"}</p></div>
        <Link href="/work-orders" className={secondaryLink}>Open work order register</Link>
      </div>
      {metrics.overdueOrders.length ? <div role="region" aria-label="Overdue work order table" tabIndex={0} data-table-scroll className="overflow-x-auto">
        <Table className="min-w-[520px]">
          <TableHeader className="bg-muted"><TableRow>
            <TableHead>Work order</TableHead><TableHead>Asset</TableHead><TableHead>Status</TableHead><TableHead>Due ({metrics.timezone})</TableHead>
          </TableRow></TableHeader>
          <TableBody>{metrics.overdueOrders.map(order => <TableRow key={order.id} className="last:border-b-0">
            <TableCell className="whitespace-normal wrap-anywhere">
              <Link href={`/work-orders/${order.id}`} className="font-semibold text-primary hover:underline">{order.title}</Link>
              <span className="block font-mono text-xs text-muted-foreground">{order.code}</span>
            </TableCell>
            <TableCell className="whitespace-normal wrap-anywhere">{order.asset_name}</TableCell>
            <TableCell><StatusBadge status={order.status} /></TableCell>
            <TableCell><time dateTime={order.due_at}>{localTimeLabel(order.due_at, metrics.timezone)}</time></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div> : <p className="p-4 text-muted-foreground">No overdue work orders.</p>}
    </section>
  </>;
}
