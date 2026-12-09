import { z } from "zod";

const text = (max: number) => z.string().trim().min(1, "Enter a value.").max(max);
const optionalText = z.string().trim().max(100).transform((value) => value || null);
export const recordId = z.uuid();
export const assetInput = z.object({
  code: text(40),
  name: text(120),
  location_id: z.uuid("Choose a location."),
  criticality: z.enum(["low", "medium", "high"]),
  status: z.enum(["operational", "down", "retired"]),
  model: optionalText,
  serial: optionalText,
  commissioned_at: z.union([z.literal(""), z.iso.date("Enter a valid calendar date.")])
    .transform((value) => value || null),
});

export const locationInput = z.object({
  code: text(40),
  name: text(120),
  parent_id: z.union([z.literal(""), recordId]).transform((value) => value || null),
});

export const assetFilters = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: assetInput.shape.status.optional().catch(undefined),
  criticality: assetInput.shape.criticality.optional().catch(undefined),
  location: recordId.optional().catch(undefined),
  archived: z.literal("1").optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
});

export function searchPattern(query: string) {
  // Match a literal substring, then quote it for PostgREST's OR grammar.
  const pattern = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return '"' + pattern.replace(/[\\"]/g, "\\$&") + '"';
}
