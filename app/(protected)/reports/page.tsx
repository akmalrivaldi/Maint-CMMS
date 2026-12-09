import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { primaryLink } from "../registry-classes";
import { listLocations, registryContext } from "../registry-data";
import { listOrderAssets } from "../work-orders/data";
import { getMetrics, getScope, localDateLabel, localTimeLabel } from "../reporting/data";
import { PeriodFilters } from "../reporting/filters";
import { filterQuery, metricValue, rows } from "../reporting/metrics";

export const metadata: Metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await registryContext()).canManage) notFound();
  const [report, assets, locations] = await Promise.all([getMetrics(await searchParams, true), listOrderAssets(), listLocations()]);
  if (!report.metrics) return <>
    <h1 className="mb-4 text-2xl font-semibold tracking-tight">Reports</h1>
    <PeriodFilters route="/reports" assets={assets} locations={locations} />
    <p role="alert" className="text-destructive">{report.error}</p>
  </>;
  const { filters, metrics } = report;
  const scope = await getScope(filters);

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <a href={`/reports/export?${filterQuery(filters)}&asOf=${encodeURIComponent(metrics.asOf)}`} className={primaryLink}>Download CSV</a>
    </div>
    <PeriodFilters route="/reports" filters={filters} assets={assets} locations={locations} />
    <p className="mb-3 text-muted-foreground">
      {localDateLabel(filters.from)} – {localDateLabel(filters.to)} · {metrics.timezone} · {scope.asset} · {scope.location}
    </p>
    <section aria-label="Period metrics" className="overflow-hidden rounded-lg border border-border bg-card">
      <div role="region" aria-label="Report metrics table" tabIndex={0} data-table-scroll className="overflow-x-auto">
        <Table className="min-w-[630px]">
          <TableHeader className="bg-muted"><TableRow>
            <TableHead>Metric</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Definition</TableHead>
          </TableRow></TableHeader>
          <TableBody>{rows(metrics).map(row => <TableRow key={row.name} className="last:border-b-0">
            <TableCell className="whitespace-normal font-medium">{row.name}</TableCell>
            <TableCell className="text-right tabular-nums">{metricValue(row.value)}{row.value !== null && (row.unit === "%" ? "%" : " h")}</TableCell>
            <TableCell className="whitespace-normal py-2 text-muted-foreground">{row.definition}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div>
    </section>
    <dl className="mt-4 grid gap-3 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
      <div><dt className="font-semibold">Report cutoff</dt><dd>{localTimeLabel(metrics.cutoff, metrics.timezone)}</dd></div>
      <div><dt className="font-semibold">Tracking coverage</dt><dd>{metrics.coveredAssets} of {metrics.observedAssets} observed assets fully covered</dd></div>
      <div><dt className="font-semibold">Repair sample</dt><dd>{metrics.repairSample} corrective orders with valid timestamps</dd></div>
      <div><dt className="font-semibold">Generated PM scope</dt><dd>{metrics.pmOnTime} on time / {metrics.pmDue} due{metrics.pmMissingDue ? ` · ${metrics.pmMissingDue} missing due dates` : ""}</dd></div>
    </dl>
    <p className="mt-4 text-xs text-muted-foreground">Location includes its descendants and reflects the asset’s current location. Observed asset time starts at commissioning or registration and ends at archival or the cutoff.</p>
    <Link href="/overview" className="mt-4 inline-block text-primary underline">Back to overview</Link>
  </>;
}
