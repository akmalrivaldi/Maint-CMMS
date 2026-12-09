import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { registryContext, pageSize } from "../registry-data";
import { secondaryLink } from "../registry-classes";
import { orderClock } from "../work-orders/data";
import { workspaceDay } from "../preventive-maintenance/data";
import { localDateLabel, localTimeLabel } from "../reporting/data";
import { partFields } from "../inventory/data";

export const metadata: Metadata = { title: "Notifications" };

const filter = z.enum(["all", "orders", "maintenance", "stock"]).catch("all");
const titles = {
  all: "All alerts",
  orders: "Overdue orders",
  maintenance: "Upcoming maintenance",
  stock: "Low stock",
};

type Kind = Exclude<keyof typeof titles, "all">;
type Notice = { id: string; title: string; detail: string; href: string };

function AlertGroup({ kind, items, total, all, page, size }: {
  kind: Kind; items: Notice[]; total: number; all: boolean; page: number; size: number;
}) {
  return <section aria-labelledby={`alerts-${kind}`} className="min-w-0 rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={`alerts-${kind}`} className="font-semibold">{titles[kind]} · {total}</h2>
      {all && total > size && <Link href={`/notifications?kind=${kind}`} className="text-primary underline">View all</Link>}
    </div>
    {items.length ? <ul className="mt-2 divide-y divide-border">
      {items.map(item => <li key={item.id} className="py-2">
        <Link href={item.href} className="font-medium text-primary wrap-anywhere hover:underline">{item.title}</Link>
        <p className="mt-1 text-xs text-muted-foreground wrap-anywhere">{item.detail}</p>
      </li>)}
    </ul> : <p className="mt-2 text-muted-foreground">No alerts in this category.</p>}
    {!all && (page > 1 || page * size < total) && <nav aria-label="Notification pages" className="mt-3 flex flex-wrap gap-2">
      {page > 1 && <Link className={secondaryLink} href={`/notifications?kind=${kind}&page=${page - 1}`}>Previous</Link>}
      {page * size < total && <Link className={secondaryLink} href={`/notifications?kind=${kind}&page=${page + 1}`}>Next</Link>}
    </nav>}
  </section>;
}

export default async function Notifications({ searchParams }: {
  searchParams: Promise<{ kind?: string; page?: string }>;
}) {
  const [{ db, workspaceId, timezone, canManage }, query] = await Promise.all([registryContext(), searchParams]);
  const kind = filter.parse(query.kind ?? "all");
  if (!canManage && kind === "maintenance") notFound();
  const all = kind === "all";
  const page = all ? 1 : z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const size = all ? 6 : pageSize;
  const start = (page - 1) * size;
  const end = start + size - 1;
  const now = orderClock();
  const today = workspaceDay(timezone, now);
  const through = new Date(today + "T00:00:00Z");
  through.setUTCDate(through.getUTCDate() + 7);
  const throughDay = through.toISOString().slice(0, 10);

  const [orders, plans, parts] = await Promise.all([
    all || kind === "orders" ? db.from("work_orders").select("id,title,code,due_at,assets(name)", { count: "exact" })
      .eq("workspace_id", workspaceId).not("status", "in", "(completed,cancelled)").lt("due_at", new Date(now).toISOString())
      .order("due_at").order("id").range(start, end) : null,
    canManage && (all || kind === "maintenance") ? db.from("pm_plans").select("id,title,next_due_at,assets!inner(name,archived_at)", { count: "exact" })
      .eq("workspace_id", workspaceId).eq("active", true).is("assets.archived_at", null)
      .gte("next_due_at", today).lte("next_due_at", throughDay).order("next_due_at").order("id").range(start, end) : null,
    all || kind === "stock" ? db.from("parts").select(partFields, { count: "exact" })
      .eq("workspace_id", workspaceId).is("archived_at", null).eq("low_stock", true)
      .order("on_hand").order("id").range(start, end) : null,
  ]);
  const errors = [orders?.error, plans?.error, parts?.error].filter(Boolean);
  if (page > 1 && errors.some(error => error?.code === "PGRST103")) redirect(`/notifications?kind=${kind}`);
  if (errors.length) throw new Error("Could not load notifications.");

  const tabs = (Object.keys(titles) as (keyof typeof titles)[]).filter(key => canManage || key !== "maintenance");
  return <>
    <h1 className="mb-2 text-2xl font-semibold tracking-tight">Notifications</h1>
    <p className="mb-4 text-sm text-muted-foreground">{canManage
      ? `Current alerts · Upcoming maintenance through ${localDateLabel(throughDay)} (${timezone})`
      : "Current alerts · Overdue orders are limited to your assignments."}</p>
    <nav aria-label="Alert categories" className="mb-4 flex flex-wrap gap-2">
      {tabs.map(key => <Link key={key} href={key === "all" ? "/notifications" : `/notifications?kind=${key}`}
        aria-current={kind === key ? "page" : undefined} className={`${secondaryLink} aria-[current=page]:bg-accent`}>{titles[key]}</Link>)}
    </nav>
    <div className={`grid gap-4 ${all ? "lg:grid-cols-2" : ""}`}>
      {orders && <AlertGroup kind="orders" total={orders.count ?? 0} all={all} page={page} size={size} items={(orders.data ?? []).map(order => ({
        id: order.id, title: order.title, href: `/work-orders/${order.id}`,
        detail: `${order.code} · ${order.assets?.name ?? "Asset"} · Due ${localTimeLabel(order.due_at!, timezone)}`,
      }))} />}
      {plans && <AlertGroup kind="maintenance" total={plans.count ?? 0} all={all} page={page} size={size} items={(plans.data ?? []).map(plan => ({
        id: plan.id, title: plan.title, href: `/preventive-maintenance/${plan.id}`,
        detail: `${plan.assets?.name ?? "Asset"} · Due ${localDateLabel(plan.next_due_at)}`,
      }))} />}
      {parts && <AlertGroup kind="stock" total={parts.count ?? 0} all={all} page={page} size={size} items={(parts.data ?? []).map(part => ({
        id: part.id, title: part.name, href: `/inventory/${part.id}`,
        detail: `${part.code} · ${part.quantity} ${part.unit} on hand · Reorder at ${part.reorder}`,
      }))} />}
    </div>
  </>;
}
