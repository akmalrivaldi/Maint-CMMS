import { z } from "zod";

export const checklistItem = z.object({
  label: z.string().trim().min(1).max(160),
  required: z.boolean(),
});
export const checklistTemplate = z.array(checklistItem).max(100);

export function readChecklist(text: string) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const required = line.startsWith("! ");
    const labelled = required || line.startsWith("- ");
    return { label: labelled ? line.slice(2).trim() : line, required };
  });
}

export function writeChecklist(items: z.infer<typeof checklistTemplate>) {
  return items.map(item => (item.required ? "! " : "- ") + item.label).join("\n");
}

export const planInput = z.object({
  title: z.string().trim().min(1, "Enter a plan title.").max(120),
  asset_id: z.uuid("Choose an asset."),
  assignee_id: z.union([z.literal(""), z.uuid()]).transform(value => value || null),
  interval_days: z.string().regex(/^\d+$/, "Enter a whole number of days.").transform(Number).pipe(
    z.number().int().min(1, "Enter at least one day.").max(3650, "Enter at most 3650 days."),
  ),
  next_due_at: z.iso.date("Enter a valid calendar date.").refine(value => value >= "0001-01-01", "Enter a valid calendar year."),
  active: z.enum(["active", "paused"]).transform(value => value === "active"),
  checklist_template: z.string().max(17000).transform(readChecklist).pipe(checklistTemplate),
});

export const planFilters = z.object({
  status: z.enum(["all", "active", "paused"]).catch("all").default("all"),
  page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
  history: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
  run: z.uuid().optional().catch(undefined),
});
