import { getMetrics, getScope } from "../../reporting/data";
import { metricsCsv } from "../../reporting/metrics";

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const values = Object.fromEntries([...new Set(search.keys())].map(key => {
    const items = search.getAll(key);
    return [key, items.length > 1 ? items : items[0]];
  }));
  const report = await getMetrics(values, true, values.asOf);
  if (!report.metrics) return new Response(report.error === "forbidden" ? "Forbidden" : report.error, {
    status: report.error === "forbidden" ? 403 : 400,
    headers: { "Cache-Control": "private, no-store" },
  });

  const { metrics, filters } = report;
  const scope = await getScope(filters);
  return new Response(metricsCsv(metrics, filters, scope), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="maint-report-${filters.from}-${filters.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
