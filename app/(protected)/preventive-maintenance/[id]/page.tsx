import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { secondaryLink } from "../../registry-classes";
import { listTechnicians } from "../../work-orders/data";
import { StatusBadge } from "../../work-orders/status-badge";
import { requirePMManager, showDate } from "../data";
import { PlanForm } from "../plan-form";
import { checklistTemplate } from "../rules";

export const metadata: Metadata = { title: "Maintenance plan details" };
const size = 15;

export default async function PlanDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; history?: string }>;
}) {
  const [{ db, workspaceId }, { id }, query] = await Promise.all([requirePMManager(), params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: plan, error } = await db.from("pm_plans").select("*, assets(name, code, archived_at)")
    .eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the maintenance plan.");
  if (!plan) notFound();

  if (query.edit === "1") {
    const history = await db.from("work_orders").select("id", { head: true, count: "exact" })
      .eq("workspace_id", workspaceId).eq("pm_plan_id", id).limit(1);
    if (history.error) throw new Error("Could not check generated orders.");
    return <>
      <Link href={`/preventive-maintenance/${id}`} className="text-muted-foreground underline">Maintenance plan</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight">Edit maintenance plan</h1>
      <PlanForm plan={plan} assetLocked={Boolean(history.count)} />
    </>;
  }

  const requested = Number(query.history);
  const page = Number.isSafeInteger(requested) && requested >= 1 && requested <= 100000 ? requested : 1;
  const offset = (page - 1) * size;
  const [history, members] = await Promise.all([
    db.from("work_orders").select("id, code, title, scheduled_for, status", { count: "exact" })
      .eq("workspace_id", workspaceId).eq("pm_plan_id", id)
      .order("scheduled_for", { ascending: false }).order("id").range(offset, offset + size - 1),
    listTechnicians(),
  ]);
  if (history.error?.code === "PGRST103" && page > 1) redirect(`/preventive-maintenance/${id}#plan-history`);
  if (history.error) throw new Error("Could not load plan history.");
  const assigned = members.find(member => member.user_id === plan.assignee_id);
  const template = checklistTemplate.safeParse(plan.checklist_template);
  const fields = [
    ["Interval", `Every ${plan.interval_days} ${plan.interval_days === 1 ? "day" : "days"}`],
    ["Next due", showDate(plan.next_due_at)],
    ["Assignee", plan.assignee_id ? (assigned?.profiles?.display_name ?? "Assigned") + (assigned && !assigned.active ? " · Inactive" : "") : "Unassigned"],
  ];
  return <>
    <Link href="/preventive-maintenance" className="text-muted-foreground underline">Preventive maintenance</Link>
    <div className="my-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{plan.title}</h1>
        <p className="mt-1 text-muted-foreground">{!plan.active ? "Paused" : plan.assets?.archived_at ? "Blocked · Asset archived" : "Active"}</p>
      </div>
      <Link href={`/preventive-maintenance/${id}?edit=1`} className={secondaryLink}>Edit plan</Link>
    </div>
    <section aria-labelledby="schedule-title" className="rounded-lg border border-border bg-card p-4">
      <h2 id="schedule-title" className="font-semibold">Schedule</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Asset</dt>
          <dd className="mt-1 wrap-anywhere"><Link href={`/assets/${plan.asset_id}`} className="underline">
            {plan.assets ? `${plan.assets.name} (${plan.assets.code})` : "Asset details"}
          </Link></dd>
        </div>
        {fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
    </section>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="template-title" className="min-w-0 rounded-lg border border-border bg-card p-4">
        <h2 id="template-title" className="font-semibold">Checklist template</h2>
        {!template.success ? <p role="alert" className="mt-2 text-destructive">Edit the plan to repair its checklist template.</p>
          : template.data.length ? <ol className="mt-2 divide-y divide-border">
            {template.data.map((item, index) => <li key={index} className="py-2">
              <p className="wrap-anywhere">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.required ? "Required" : "Optional"}</p>
            </li>)}
          </ol> : <p className="mt-2 text-muted-foreground">No checklist items will be added to future orders.</p>}
      </section>
      <section id="plan-history" aria-labelledby="plan-history-title" className="min-w-0 rounded-lg border border-border bg-card p-4">
        <h2 id="plan-history-title" className="font-semibold">Generated work orders</h2>
        {history.data.length ? <ol className="mt-2 divide-y divide-border">
          {history.data.map(order => <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <Link href={`/work-orders/${order.id}`} className="font-medium text-primary wrap-anywhere hover:underline">{order.title}</Link>
              <p className="mt-1 text-xs text-muted-foreground">{order.scheduled_for && <time dateTime={order.scheduled_for}>{showDate(order.scheduled_for)}</time>}
                {" · "}<span className="font-mono wrap-anywhere">{order.code}</span></p>
            </div>
            <StatusBadge status={order.status} />
          </li>)}
        </ol> : <p className="mt-2 text-muted-foreground">No work orders have been generated for this plan.</p>}
        {(page > 1 || offset + history.data.length < (history.count ?? 0)) &&
          <nav aria-label="Generated order pages" className="mt-3 flex gap-2">
            {page > 1 && <Link className={secondaryLink} href={`?history=${page - 1}#plan-history`}>Newer orders</Link>}
            {offset + history.data.length < (history.count ?? 0) &&
              <Link className={secondaryLink} href={`?history=${page + 1}#plan-history`}>Earlier orders</Link>}
          </nav>}
      </section>
    </div>
  </>;
}
