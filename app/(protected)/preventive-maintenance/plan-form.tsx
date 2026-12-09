import Link from "next/link";
import { RegistryForm } from "../registry-form";
import { listOrderAssets, listTechnicians } from "../work-orders/data";
import { savePlan } from "./actions";
import type { Plan } from "./data";
import { checklistTemplate, writeChecklist } from "./rules";

export async function PlanForm({ plan, assetLocked = false }: { plan?: Plan; assetLocked?: boolean }) {
  const [assets, technicians] = await Promise.all([listOrderAssets(), listTechnicians()]);
  const choices = assets.filter(asset => assetLocked ? asset.id === plan?.asset_id
    : !asset.archived_at || asset.id === plan?.asset_id);
  if (!choices.length) return <p>Create an active <Link href="/assets" className="underline">asset</Link> before adding a plan.</p>;
  const template = plan ? checklistTemplate.safeParse(plan.checklist_template) : null;
  return <RegistryForm action={savePlan.bind(null, plan?.id ?? null, plan?.revision ?? 0)}
    cancel={plan ? `/preventive-maintenance/${plan.id}` : "/preventive-maintenance"} fields={[
      { name: "title", label: "Plan title", max: 120, required: true, value: plan?.title },
      { name: "asset_id", label: "Asset", required: true, value: plan?.asset_id,
        hint: assetLocked ? "Generated orders keep this asset." : undefined,
        options: [
          ...(!assetLocked ? [{ value: "", label: "Choose an asset" }] : []),
          ...choices.map(asset => ({ value: asset.id, label: `${asset.name} (${asset.code})${asset.archived_at ? " · Archived" : ""}` })),
        ] },
      { name: "interval_days", label: "Repeat every (days)", required: true, type: "number", value: String(plan?.interval_days ?? 30) },
      { name: "next_due_at", label: "Next due date", type: "date", required: true, value: plan?.next_due_at,
        hint: "Future dates are calculated from this scheduled date." },
      { name: "assignee_id", label: "Assigned technician", value: plan?.assignee_id, options: [
        { value: "", label: "Unassigned" },
        ...technicians.filter(member => member.active || member.user_id === plan?.assignee_id).map(member => ({
          value: member.user_id, label: (member.profiles?.display_name ?? "Workspace technician") + (member.active ? "" : " · Inactive"),
        })),
      ] },
      { name: "active", label: "Schedule status", value: plan?.active === false ? "paused" : "active", options: [
        { value: "active", label: "Active" }, { value: "paused", label: "Paused" },
      ] },
      { name: "checklist_template", label: "Checklist template", type: "textarea", max: 17000,
        value: template?.success ? writeChecklist(template.data) : "",
        hint: "Enter one item per line. Start a required item with ! and a space." },
    ]} />;
}
