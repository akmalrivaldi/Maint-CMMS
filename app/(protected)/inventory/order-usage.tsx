import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { registryContext } from "../registry-data";
import { secondaryLink } from "../registry-classes";
import { issueOptions, movementFields } from "./data";
import { MovementLedger } from "./ledger";
import { StockForm } from "./stock-form";

const size = 15;

export async function OrderUsage({ order, canIssue, showForm, usage }: {
  order: string; canIssue: boolean; showForm: boolean; usage?: string;
}) {
  const { db, workspaceId, timezone } = await registryContext();
  if (showForm && !canIssue) notFound();
  const requested = Number(usage);
  const page = Number.isSafeInteger(requested) && requested >= 1 && requested <= 100000 ? requested : 1;
  const offset = (page - 1) * size;
  const route = `/work-orders/${order}`;
  const [history, choices] = await Promise.all([
    db.from("stock_movements").select(movementFields, { count: "exact" })
      .eq("workspace_id", workspaceId).eq("work_order_id", order)
      .order("created_at", { ascending: false }).order("id").range(offset, offset + size - 1),
    showForm ? issueOptions() : [],
  ]);
  if (history.error?.code === "PGRST103" && page > 1) redirect(route + "#parts-usage");
  if (history.error) throw new Error("Could not load work order parts usage.");
  return <section id="parts-usage" aria-labelledby="parts-usage-title" className="mt-4 rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="parts-usage-title" className="font-semibold">Parts usage</h2>
      {canIssue && !showForm && <Link href={route + "?issue=1#parts-usage"} className={secondaryLink}>Issue a part</Link>}
    </div>
    {showForm && (choices.length
      ? <div className="mt-3"><StockForm kind="issue" order={order} choices={choices} cancel={route + "#parts-usage"} /></div>
      : <p className="mt-3 text-muted-foreground">No active parts have stock available.</p>)}
    <MovementLedger timezone={timezone} movements={history.data} onOrder showBalance={false} />
    {(page > 1 || offset + history.data.length < (history.count ?? 0)) &&
      <nav aria-label="Usage pages" className="mt-3 flex gap-2">
        {page > 1 && <Link href={`${route}?usage=${page - 1}#parts-usage`} className={secondaryLink}>Newer movements</Link>}
        {offset + history.data.length < (history.count ?? 0) &&
          <Link href={`${route}?usage=${page + 1}#parts-usage`} className={secondaryLink}>Earlier movements</Link>}
      </nav>}
  </section>;
}
