import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { registryContext } from "../../registry-data";
import { OrderUsage } from "../../inventory/order-usage";
import { secondaryLink } from "../../registry-classes";
import { addChecklist, changeStatus, setChecklist } from "../actions";
import { listTechnicians, orderClock, orderDateTime } from "../data";
import { OrderForm } from "../order-form";
import { availableTransitions, closed, id as recordId, isOverdue, priorities, statusLabels, types } from "../rules";
import { WorkAction } from "../work-action";

import { StatusBadge } from "../status-badge";

export const metadata: Metadata = { title: "Work order details" };
const eventLabels: Record<string, string> = {
  created: "Work order created",
  assignment_changed: "Assignment changed",
  details_updated: "Details updated",
  checklist_added: "Checklist item added",
  checklist_completed: "Checklist item completed",
  checklist_reopened: "Checklist item reopened",
  stock_issue: "Part issued",
  stock_adjust: "Stock adjusted",
};
const field = "mt-1 block min-h-10 w-full rounded-md border border-input bg-card px-3 text-sm font-normal";

export default async function WorkOrderDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; history?: string; issue?: string; usage?: string }>;
}) {
  const { id } = await params;
  const { db, workspaceId, timezone, canManage, userId, role } = await registryContext();
  if (!recordId.safeParse(id).success) notFound();
  const { data: order, error } = await db.from("work_orders").select("*, assets(name, code)")
    .eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load work order.");
  if (!order) notFound();

  const editable = canManage && !closed(order.status) && order.status !== "review";
  const query = await searchParams;
  if (query.edit === "1") {
    if (!editable) notFound();
    return <>
      <Link href={`/work-orders/${id}`} className="text-muted-foreground underline">Work order details</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight">Edit work order</h1>
      <OrderForm order={order} />
    </>;
  }

  const requestedPage = Number(query.history);
  const historyPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000 ? requestedPage : 1;
  const historyOffset = (historyPage - 1) * 25;
  const [checklist, events, technicians] = await Promise.all([
    db.from("checklist_items").select("id, label, required, done_at").eq("workspace_id", workspaceId)
      .eq("work_order_id", id).order("position"),
    db.from("work_order_events").select("id, event_type, actor_id, from_status, to_status, note, created_at", { count: "exact" })
      .eq("workspace_id", workspaceId).eq("order_id", id).order("created_at", { ascending: false }).order("id").range(historyOffset, historyOffset + 24),
    listTechnicians(),
  ]);
  if (events.error?.code === "PGRST103" && historyPage > 1) redirect(`/work-orders/${id}#order-timeline`);
  if (checklist.error || events.error) throw new Error("Could not load work order activity.");
  const actorIds = [...new Set(events.data.map(event => event.actor_id))];
  const people = actorIds.length ? await db.from("profiles").select("user_id, display_name").in("user_id", actorIds) : null;
  if (people?.error) throw new Error("Could not load timeline authors.");
  const authors = new Map(people?.data?.map(person => [person.user_id, person.display_name]));
  const assignee = technicians.find(member => member.user_id === order.assignee_id);
  const assigned = order.assignee_id === userId;
  const canCheck = !canManage && assigned && order.status === "in_progress";
  const canIssue = canCheck || (canManage && ["open", "in_progress", "on_hold"].includes(order.status));
  const transitions = availableTransitions(order.status, role, assigned);
  const overdue = isOverdue(order.status, order.due_at, orderClock());
  const details = [
    ["Type", types[order.type]],
    ["Priority", priorities[order.priority]],
    ["Assignee", order.assignee_id ? (assignee?.profiles?.display_name ?? "Assigned") + (assignee && !assignee.active ? " · Inactive" : "") : "Unassigned"],
    [`Due (${timezone})`, order.due_at ? orderDateTime(timezone).format(new Date(order.due_at)) : "—"],
    [`Started (${timezone})`, order.started_at ? orderDateTime(timezone).format(new Date(order.started_at)) : "—"],
    [`Completed (${timezone})`, order.completed_at ? orderDateTime(timezone).format(new Date(order.completed_at)) : "—"],
  ];

  return <>
    <Link href="/work-orders" className="text-muted-foreground underline">Work orders</Link>
    <div className="my-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-xs text-muted-foreground">{order.code}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight wrap-anywhere">{order.title}</h1>
        <p className="mt-2 font-semibold"><StatusBadge status={order.status} />{overdue && <span className="ml-3 text-destructive">Overdue</span>}</p>
      </div>
      {editable && <Link href={`/work-orders/${id}?edit=1`} className={secondaryLink}>Edit work order</Link>}
    </div>
    <section aria-labelledby="order-overview" className="rounded-lg border border-border bg-card p-4">
      <h2 id="order-overview" className="font-semibold">Overview</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Asset</dt><dd className="mt-1 wrap-anywhere">
          <Link className="underline" href={`/assets/${order.asset_id}`}>{order.assets ? `${order.assets.name} (${order.assets.code})` : "Asset details"}</Link>
        </dd></div>
        {details.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      {order.description && <p className="mt-4 whitespace-pre-wrap wrap-anywhere">{order.description}</p>}
    </section>
    {transitions.length > 0 && <section aria-labelledby="order-actions" className="mt-4 rounded-lg border border-border bg-card p-4">
      <h2 id="order-actions" className="font-semibold">Actions</h2>
      <div className="mt-3 flex flex-wrap items-start gap-3">
        {transitions.map(({status, label}) => {
          const action = changeStatus.bind(null, id, order.revision, status);
          if (status === "cancelled") return <details key={status} className="w-fit max-w-full rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer font-medium text-destructive">{label}</summary>
            <div className="mt-3"><WorkAction action={action} label="Confirm cancellation" danger>
              <label className="block text-xs font-semibold">Cancellation reason
                <textarea name="reason" required maxLength={500} rows={2} className={`${field} py-2`} />
              </label>
            </WorkAction></div>
          </details>;
          return <WorkAction key={status} action={action} label={label} />;
        })}
      </div>
    </section>}
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="order-checklist" className="min-w-0 rounded-lg border border-border bg-card p-4">
        <h2 id="order-checklist" className="font-semibold">Checklist</h2>
        {checklist.data.length ? <ul className="mt-2 divide-y divide-border">
          {checklist.data.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="wrap-anywhere">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.required ? "Required" : "Optional"} · {item.done_at ? "Done" : "Incomplete"}</p>
            </div>
            {canCheck && <WorkAction action={setChecklist.bind(null, id, order.revision, item.id, !item.done_at)}
              label={item.done_at ? "Mark incomplete" : "Mark done"} />}
          </li>)}
        </ul> : <p className="mt-2 text-muted-foreground">No checklist items.</p>}
        {editable && <div className="mt-4 border-t border-border pt-4"><WorkAction action={addChecklist.bind(null, id, order.revision)} label="Add checklist item">
          <label className="block text-xs font-semibold">Checklist item
            <input name="label" required maxLength={160} className={field} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input name="required" type="checkbox" /> Required for review</label>
        </WorkAction></div>}
      </section>
      <section aria-labelledby="order-timeline" className="min-w-0 rounded-lg border border-border bg-card p-4">
        <h2 id="order-timeline" className="font-semibold">Timeline</h2>
        {events.data.length ? <ol className="mt-2 divide-y divide-border">
          {events.data.map(event => <li key={event.id} className="py-2">
            <p className="font-medium wrap-anywhere">
              {event.event_type === "status_changed" && event.from_status && event.to_status
                ? `${statusLabels[event.from_status]} → ${statusLabels[event.to_status]}`
                : eventLabels[event.event_type] ?? "Work order activity"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{authors.get(event.actor_id) ?? "Workspace member"} · <time dateTime={event.created_at}>{orderDateTime(timezone).format(new Date(event.created_at))}</time></p>
            {event.note && <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{event.note}</p>}
          </li>)}
        </ol> : <p className="mt-2 text-muted-foreground">No recorded activity.</p>}
        {(historyPage > 1 || historyOffset + events.data.length < (events.count ?? 0)) &&
          <nav aria-label="Timeline pages" className="mt-4 flex flex-wrap gap-2">
            {historyPage > 1 && <Link className={secondaryLink} href={`/work-orders/${id}?history=${historyPage - 1}#order-timeline`}>Newer activity</Link>}
            {historyOffset + events.data.length < (events.count ?? 0) &&
              <Link className={secondaryLink} href={`/work-orders/${id}?history=${historyPage + 1}#order-timeline`}>Earlier activity</Link>}
          </nav>}
      </section>
    </div>
    <OrderUsage order={id} canIssue={canIssue} showForm={query.issue === "1"} usage={query.usage} />
  </>;
}
