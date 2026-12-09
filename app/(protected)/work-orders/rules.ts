import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

type Status = Database["public"]["Enums"]["work_order_status"];
type Role = Database["public"]["Enums"]["workspace_role"];
export const statusLabels: Record<Status, string> = {
  open: "Open", in_progress: "In progress", on_hold: "On hold", review: "Review", completed: "Completed", cancelled: "Cancelled",
};
export const types = { corrective: "Corrective", preventive: "Preventive", inspection: "Inspection" };
export const priorities = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" };
export const closed = (status: Status) => status === "completed" || status === "cancelled";
export const id = z.uuid();
export const revision = z.number().int().nonnegative().max(2147483647);
const required = (length: number) => z.string().trim().min(1, "Enter a value.").max(length);
const due = z.union([z.literal(""), z.iso.datetime({ local: true, precision: -1 }).refine(value => !value.endsWith("Z"))])
  .transform(value => value || null);
export const orderInput = z.object({
  code: required(40), title: required(120),
  description: z.string().trim().max(2000).transform(value => value || null),
  asset_id: id, assignee_id: z.union([z.literal(""), id]).transform(value => value || null),
  type: z.enum(["corrective", "preventive", "inspection"]),
  priority: z.enum(["low", "medium", "high", "urgent"]), due_at: due,
});
export const nextStatus = z.enum(["in_progress", "on_hold", "review", "completed", "cancelled"]);
export const checklistLabel = required(160);
export const reasonInput = z.string().trim().max(500);
export const filtersInput = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: z.enum(["open", "in_progress", "on_hold", "review", "completed", "cancelled"]).optional().catch(undefined),
  type: orderInput.shape.type.optional().catch(undefined),
  priority: orderInput.shape.priority.optional().catch(undefined),
  assignee: id.optional().catch(undefined),
  sort: z.enum(["newest", "oldest", "due", "code"]).catch("newest").default("newest"),
  page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
});

type Transition = { status: z.infer<typeof nextStatus>; label: string };
export function availableTransitions(status: Status, role: Role, assigned: boolean): Transition[] {
  if (closed(status)) return [];
  if (role !== "technician") {
    const cancel: Transition = { status: "cancelled", label: "Cancel work order" };
    return status === "review"
      ? [{ status: "completed", label: "Approve completion" }, { status: "in_progress", label: "Return for rework" }, cancel]
      : [cancel];
  }
  if (!assigned) return [];
  if (status === "open") return [{ status: "in_progress", label: "Start work" }];
  if (status === "on_hold") return [{ status: "in_progress", label: "Resume work" }];
  return status === "in_progress" ? [{ status: "on_hold", label: "Put on hold" }, { status: "review", label: "Submit for review" }] : [];
}

export function isOverdue(status: Status, dueAt: string | null, now: number) {
  return !closed(status) && dueAt !== null && Date.parse(dueAt) < now;
}
