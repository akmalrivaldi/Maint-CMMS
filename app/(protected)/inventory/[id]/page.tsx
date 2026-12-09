import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { registryContext } from "../../registry-data";
import { ArchiveForm } from "../../registry-form";
import { secondaryLink } from "../../registry-classes";
import { archivePart } from "../actions";
import { movementFields, partFields } from "../data";
import { MovementLedger } from "../ledger";
import { PartForm } from "../part-form";
import { movementKind, movementLabels } from "../rules";
import { StockForm } from "../stock-form";

export const metadata: Metadata = { title: "Spare part details" };
const size = 15;

export default async function PartDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; move?: string; history?: string }>;
}) {
  const [{ db, workspaceId, timezone, canManage }, { id }, query] = await Promise.all([registryContext(), params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: part, error } = await db.from("parts").select(partFields).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load part.");
  if (!part) notFound();

  const editable = canManage && !part.archived_at;
  const route = `/inventory/${id}`;
  if (query.edit === "1") {
    if (!editable) notFound();
    return <>
      <Link href={route} className="text-muted-foreground underline">Part details</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight">Edit part</h1>
      <PartForm part={part} />
    </>;
  }
  const operation = movementKind.safeParse(query.move);
  if (query.move && (!editable || !operation.success)) notFound();

  const requested = Number(query.history);
  const page = Number.isSafeInteger(requested) && requested >= 1 && requested <= 100000 ? requested : 1;
  const offset = (page - 1) * size;
  const history = await db.from("stock_movements").select(movementFields, { count: "exact" })
    .eq("workspace_id", workspaceId).eq("part_id", id).order("created_at", { ascending: false }).order("id").range(offset, offset + size - 1);
  if (history.error?.code === "PGRST103" && page > 1) redirect(route + "#movement-ledger");
  if (history.error) throw new Error("Could not load the movement ledger.");

  return <>
    <Link href="/inventory" className="text-muted-foreground underline">Inventory</Link>
    <div className="my-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-xs text-muted-foreground">{part.code}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight wrap-anywhere">{part.name}</h1>
        <p className="mt-1 font-medium">{part.archived_at ? "Archived" : part.low_stock ? "Low stock" : "In stock"}</p>
      </div>
      {editable && <Link href={route + "?edit=1"} className={secondaryLink}>Edit part</Link>}
    </div>
    <section aria-label="Stock balance" className="rounded-lg border border-border bg-card p-4">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">On hand</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums wrap-anywhere">{part.quantity} {part.unit}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Reorder point</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums wrap-anywhere">{part.reorder} {part.unit}</dd></div>
      </dl>
    </section>
    {editable && <section aria-label="Stock actions" className="mt-4">
      <nav aria-label="Movement types" className="flex flex-wrap gap-2">
        {(["receive", "issue", "adjust"] as const).map(kind => <Link key={kind} href={`${route}?move=${kind}#stock-form`}
          className={`${secondaryLink} aria-[current=page]:bg-accent`} aria-current={operation.data === kind ? "page" : undefined}>
          {kind === "receive" ? "Receive stock" : kind === "issue" ? "Issue stock" : "Adjust stock"}
        </Link>)}
      </nav>
      {operation.success && <div id="stock-form" className="mt-4">
        <h2 className="mb-2 font-semibold">{movementLabels[operation.data]}</h2>
        <StockForm key={operation.data} kind={operation.data} part={id} cancel={route} />
      </div>}
    </section>}
    <section id="movement-ledger" aria-labelledby="movement-ledger-title" className="mt-6 rounded-lg border border-border bg-card p-4">
      <h2 id="movement-ledger-title" className="font-semibold">Movement ledger</h2>
      {!canManage && <p className="mt-1 text-sm text-muted-foreground">Movements linked to work orders you can access.</p>}
      <MovementLedger timezone={timezone} movements={history.data} showBalance={canManage} />
      {(page > 1 || offset + history.data.length < (history.count ?? 0)) &&
        <nav aria-label="Movement pages" className="mt-3 flex gap-2">
          {page > 1 && <Link href={`${route}?history=${page - 1}#movement-ledger`} className={secondaryLink}>Newer movements</Link>}
          {offset + history.data.length < (history.count ?? 0) &&
            <Link href={`${route}?history=${page + 1}#movement-ledger`} className={secondaryLink}>Earlier movements</Link>}
        </nav>}
    </section>
    {editable && <ArchiveForm action={archivePart.bind(null, id)} kind="part" />}
  </>;
}
