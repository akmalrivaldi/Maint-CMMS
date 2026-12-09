import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { registryContext } from "../../../registry-data";
import { primaryLink, secondaryLink } from "../../../registry-classes";
import { RegistryForm, type Field } from "../../../registry-form";
import { addDowntime, endDowntime } from "../../../reporting/downtime-actions";
import { localTimeLabel } from "../../../reporting/data";

export const metadata: Metadata = { title: "Asset downtime" };
const size = 15;

export default async function AssetDowntime({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ record?: string; close?: string; page?: string }>;
}) {
  const [{ db, workspaceId, timezone, canManage }, { id }, query] = await Promise.all([registryContext(), params, searchParams]);
  if (!canManage || !z.uuid().safeParse(id).success) notFound();
  const route = `/assets/${id}/downtime`;
  const { data: asset, error } = await db.from("assets").select("name,code").eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load asset.");
  if (!asset) notFound();

  const coverage = query.record === "coverage";
  const record = query.record === "event";
  const close = query.close && z.uuid().safeParse(query.close).success ? query.close : null;
  if (query.close && !close) notFound();
  if (coverage || record || close) {
    const fields: Field[] = [
      ...(!close ? [{ name: "began", label: `Start (${timezone})`, required: true, type: "datetime-local" as const }] : []),
      { name: "finished", label: `End (${timezone})`, required: coverage || Boolean(close), type: "datetime-local",
        hint: record ? "Leave blank if downtime is ongoing." : undefined },
    ];
    if (close) {
      const { data, error: eventError } = await db.from("downtime_events").select("id").eq("workspace_id", workspaceId)
        .eq("asset_id", id).eq("id", close).is("ended_at", null).maybeSingle();
      if (eventError) throw new Error("Could not load downtime.");
      if (!data) notFound();
    }
    if (record) {
      const options = [{ value: "", label: "No linked order" }];
      for (let start = 0; ; start += 500) {
        const { data, error: orderError } = await db.from("work_orders").select("id,code,title").eq("workspace_id", workspaceId)
          .eq("asset_id", id).order("created_at", { ascending: false }).order("id").range(start, start + 499);
        if (orderError) throw new Error("Could not load related work orders.");
        options.push(...data.map(order => ({ value: order.id, label: order.code + " · " + order.title })));
        if (data.length < 500) break;
      }
      fields.push({ name: "explanation", label: "Reason", type: "textarea", max: 500, required: true },
        { name: "linked_order", label: "Related work order", options });
    }
    const heading = close ? "End downtime" : coverage ? "Confirm tracking coverage" : "Record downtime";
    return <>
      <Link href={route} className="text-muted-foreground underline">Downtime</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight">{heading}</h1>
      {coverage && <p className="mb-4 max-w-prose text-muted-foreground">Confirm only intervals when this asset was monitored continuously and all downtime was recorded. Coverage is used to calculate calendar availability.</p>}
      <RegistryForm action={close ? endDowntime.bind(null, id, close) : addDowntime.bind(null, id, coverage)}
        fields={fields} cancel={route} submitLabel={heading} />
    </>;
  }

  const requested = Number(query.page);
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  const offset = (page - 1) * size;
  const [events, periods] = await Promise.all([
    db.from("downtime_events").select("id,started_at,ended_at,reason,work_order_id,work_orders(code)", { count: "exact" })
      .eq("workspace_id", workspaceId).eq("asset_id", id).order("started_at", { ascending: false }).order("id").range(offset, offset + size - 1),
    db.from("downtime_coverage").select("id,started_at,ended_at")
      .eq("workspace_id", workspaceId).eq("asset_id", id).order("ended_at", { ascending: false }).order("id").limit(10),
  ]);
  if (events.error?.code === "PGRST103" && page > 1) redirect(route);
  if (events.error || periods.error) throw new Error("Could not load asset downtime.");
  return <>
    <Link href={`/assets/${id}`} className="text-muted-foreground underline">{asset.name}</Link>
    <div className="my-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Downtime</h1>
      <Link href={route + "?record=event"} className={primaryLink}>Record downtime</Link>
    </div>
    <section aria-labelledby="events-title" className="rounded-lg border border-border bg-card p-4">
      <h2 id="events-title" className="font-semibold">Recorded downtime ({timezone})</h2>
      {events.data.length ? <div role="region" aria-label="Downtime records table" tabIndex={0} data-table-scroll className="mt-3 overflow-x-auto">
        <Table className="min-w-[620px]">
          <TableHeader className="bg-muted"><TableRow>
            {["Start", "End", "Reason", "Work order", "Action"].map(label => <TableHead key={label}>{label}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{events.data.map(event => <TableRow key={event.id} className="last:border-b-0">
            <TableCell>{localTimeLabel(event.started_at, timezone)}</TableCell>
            <TableCell>{event.ended_at ? localTimeLabel(event.ended_at, timezone) : "Ongoing"}</TableCell>
            <TableCell className="whitespace-normal wrap-anywhere">{event.reason}</TableCell>
            <TableCell>{event.work_order_id && event.work_orders
              ? <Link className="text-primary underline" href={`/work-orders/${event.work_order_id}`}>{event.work_orders.code}</Link> : "—"}</TableCell>
            <TableCell>{event.ended_at ? "—" : <Link className={secondaryLink} href={`${route}?close=${event.id}`}>End downtime</Link>}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div> : <p className="mt-2 text-muted-foreground">No downtime has been recorded.</p>}
      {(page > 1 || offset + events.data.length < (events.count ?? 0)) && <nav aria-label="Downtime pages" className="mt-3 flex gap-2">
        {page > 1 && <Link className={secondaryLink} href={`${route}?page=${page - 1}`}>Newer events</Link>}
        {offset + events.data.length < (events.count ?? 0) && <Link className={secondaryLink} href={`${route}?page=${page + 1}`}>Earlier events</Link>}
      </nav>}
    </section>
    <section aria-labelledby="coverage-title" className="mt-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="coverage-title" className="font-semibold">Recent tracking coverage</h2>
        <Link className={secondaryLink} href={route + "?record=coverage"}>Confirm coverage</Link>
      </div>
      {periods.data.length ? <ul className="mt-2 divide-y divide-border">
        {periods.data.map(period => <li key={period.id} className="py-2">{localTimeLabel(period.started_at, timezone)} – {localTimeLabel(period.ended_at, timezone)}</li>)}
      </ul> : <p className="mt-2 text-muted-foreground">No confirmed coverage for this asset.</p>}
    </section>
  </>;
}
