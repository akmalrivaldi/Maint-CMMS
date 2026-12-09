import Link from "next/link";
import { registryContext } from "../registry-data";
import { RegistryForm } from "../registry-form";
import { saveOrder } from "./actions";
import { dateInput, listOrderAssets, listTechnicians, type WorkOrder } from "./data";
import { priorities, types } from "./rules";

export async function OrderForm({ order }: { order?: WorkOrder }) {
  const [{ timezone }, allAssets, technicians] = await Promise.all([registryContext(), listOrderAssets(), listTechnicians()]);
  const assets = allAssets.filter(asset => !asset.archived_at || asset.id === order?.asset_id);
  if (!assets.length) return <p>Create an active <Link href="/assets" className="underline">asset</Link> before adding a work order.</p>;
  const assignees = technicians.filter(member => member.active || member.user_id === order?.assignee_id);
  return <RegistryForm action={saveOrder.bind(null, order?.id ?? null, order?.revision ?? 0)}
    cancel={order ? `/work-orders/${order.id}` : "/work-orders"} fields={[
      { name: "code", label: "Order code", value: order?.code, max: 40, required: true },
      { name: "title", label: "Title", value: order?.title, max: 120, required: true },
      { name: "asset_id", label: "Asset", value: order?.asset_id, required: true, options: [
        { value: "", label: "Choose an asset" }, ...assets.map(asset => ({ value: asset.id, label: `${asset.name} (${asset.code})${asset.archived_at ? " · Archived" : ""}` })),
      ] },
      { name: "assignee_id", label: "Assigned technician", value: order?.assignee_id, options: [
        { value: "", label: "Unassigned" }, ...assignees.map(member => ({
          value: member.user_id, label: (member.profiles?.display_name ?? "Workspace technician") + (member.active ? "" : " · Inactive"),
        })),
      ] },
      { name: "type", label: "Type", value: order?.type ?? "corrective", required: true,
        options: Object.entries(types).map(([value, label]) => ({ value, label })) },
      { name: "priority", label: "Priority", value: order?.priority ?? "medium", required: true,
        options: Object.entries(priorities).map(([value, label]) => ({ value, label })) },
      { name: "due_at", label: `Due date and time (${timezone})`, value: dateInput(order?.due_at, timezone), type: "datetime-local" },
      { name: "description", label: "Description", value: order?.description, max: 2000, type: "textarea" },
    ]} />;
}
