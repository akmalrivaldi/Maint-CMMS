import { z } from "zod";

export const movementKind = z.enum(["receive", "issue", "adjust"]);
export type MovementKind = z.infer<typeof movementKind>;
const amount = z.string().trim().max(48);
const unsigned = /^[0-9]+(?:\.[0-9]+)?$/;
const signed = /^-?[0-9]+(?:\.[0-9]+)?$/;
export const reorderPoint = amount.regex(unsigned, "Enter a non-negative decimal quantity.");
export const positiveQuantity = amount.regex(unsigned, "Enter a positive decimal quantity.")
  .refine(value => /[1-9]/.test(value), "Enter a quantity greater than zero.");
export const signedQuantity = amount.regex(signed, "Enter a signed decimal quantity.")
  .refine(value => /[1-9]/.test(value), "Enter a nonzero adjustment.");

export const partInput = z.object({
  code: z.string().trim().min(1, "Enter a part code.").max(40),
  name: z.string().trim().min(1, "Enter a part name.").max(120),
  unit: z.string().trim().min(1, "Enter a unit.").max(32),
  reorder_point: reorderPoint,
});

export function movementInput(kind: MovementKind) {
  return z.object({
    part_id: z.uuid("Choose an active part."),
    quantity: kind === "adjust" ? signedQuantity : positiveQuantity,
    reason: z.string().trim().min(1, "Enter a reason.").max(500),
  });
}

export const inventoryFilters = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: z.enum(["active", "low", "archived"]).catch("active").default("active"),
  page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
});

export const movementLabels: Record<string, string> = {
  receive: "Receipt", issue: "Issue", adjust: "Adjustment", legacy: "Historical movement",
};
export const signedDisplay = (value: string) => value.startsWith("-") ? value : "+" + value;
