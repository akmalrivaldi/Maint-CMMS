import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { criticalities, displayDate, registryContext, statuses } from "../../registry-data";
import { localTimeLabel } from "../../reporting/data";
import { archiveRecord } from "../../registry-actions";
import { recordId } from "../../registry-input";
import { ArchiveForm } from "../../registry-form";
import { secondaryLink } from "../../registry-classes";
import { AssetForm } from "../asset-form";

export const metadata: Metadata = { title: "Asset details" };

export default async function AssetDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { db, workspaceId, timezone, canManage } = await registryContext();
  if (!recordId.safeParse(id).success) notFound();

  const { data: asset, error } = await db.from("assets").select("*, locations(name,code)")
    .eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load asset.");
  if (!asset) notFound();

  const editable = canManage && !asset.archived_at;
  if ((await searchParams).edit === "1") {
    if (!editable) notFound();
    return (
      <>
        <Link href={`/assets/${id}`} className="text-muted-foreground underline">Asset details</Link>
        <h1 className="my-4 text-2xl font-semibold tracking-tight">Edit asset</h1>
        <AssetForm asset={asset} />
      </>
    );
  }

  const [history, downtime] = await Promise.all([
    db.from("work_orders").select("id, code, title, status, created_at")
      .eq("workspace_id", workspaceId).eq("asset_id", id).order("created_at", { ascending: false }).order("id").limit(10),
    canManage ? db.from("downtime_events").select("id, reason, started_at, ended_at")
      .eq("workspace_id", workspaceId).eq("asset_id", id).order("started_at", { ascending: false }).order("id").limit(10) : null,
  ]);
  if (history.error || downtime?.error) throw new Error("Could not load asset history.");

  const details = [
    ["Location", asset.locations ? `${asset.locations.name} (${asset.locations.code})` : "—"],
    ["Criticality", criticalities[asset.criticality as keyof typeof criticalities]],
    ["Status", statuses[asset.status as keyof typeof statuses]],
    ["Model", asset.model ?? "—"],
    ["Serial number", asset.serial ?? "—"],
    ["Commissioned date", asset.commissioned_at ? displayDate.format(new Date(asset.commissioned_at)) : "—"],
  ];

  return (
    <>
      <Link href="/assets" className="text-muted-foreground underline">Assets</Link>
      <div className="my-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{asset.name}</h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground wrap-anywhere">{asset.code}</p>
        </div>
        {editable && <Link href={`/assets/${id}?edit=1`} className={secondaryLink}>Edit asset</Link>}
      </div>
      {asset.archived_at && <p className="mb-4 font-semibold">Archived on {localTimeLabel(asset.archived_at, timezone)}</p>}
      <section aria-labelledby="asset-overview" className="rounded-lg border border-border bg-card p-4">
        <h2 id="asset-overview" className="font-semibold">Overview</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {details.map(([label, value]) => <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 wrap-anywhere">{value}</dd>
          </div>)}
        </dl>
      </section>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="asset-history">
          <h2 id="asset-history" className="font-semibold">Recent work orders</h2>
          {history.data.length ? <ul className="mt-2 divide-y divide-border">
            {history.data.map((order) => <li key={order.id} className="py-2">
              <Link className="wrap-anywhere font-medium text-primary hover:underline" href={`/work-orders/${order.id}`}>{order.title}</Link>
              <p className="mt-1 text-xs text-muted-foreground"><span className="font-mono">{order.code}</span> · {order.status.replaceAll("_", " ")} · {localTimeLabel(order.created_at, timezone)}</p>
            </li>)}
          </ul> : <p className="mt-2 text-muted-foreground">No visible work orders for this asset.</p>}
        </section>
        {downtime && <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="asset-downtime">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="asset-downtime" className="font-semibold">Recent downtime</h2>
            <Link href={`/assets/${id}/downtime`} className="text-primary underline">Manage downtime</Link>
          </div>
          {downtime.data.length ? <ul className="mt-2 divide-y divide-border">
            {downtime.data.map((event) => <li key={event.id} className="py-2">
              <p className="wrap-anywhere">{event.reason}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {localTimeLabel(event.started_at, timezone)} – {event.ended_at ? localTimeLabel(event.ended_at, timezone) : "Ongoing"}
              </p>
            </li>)}
          </ul> : <p className="mt-2 text-muted-foreground">No downtime recorded.</p>}
        </section>}
      </div>
      {editable && <ArchiveForm action={archiveRecord.bind(null, "asset", id)} kind="asset" />}
    </>
  );
}
