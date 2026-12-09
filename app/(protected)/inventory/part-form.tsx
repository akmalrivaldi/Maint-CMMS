import { RegistryForm } from "../registry-form";
import { savePart } from "./actions";

type EditablePart = { id: string; code: string; name: string; unit: string; reorder: string | null };

export function PartForm({ part }: { part?: EditablePart }) {
  return <RegistryForm action={savePart.bind(null, part?.id ?? null)} cancel={part ? `/inventory/${part.id}` : "/inventory"} fields={[
    { name: "code", label: "Part code", value: part?.code, max: 40, required: true },
    { name: "name", label: "Part name", value: part?.name, max: 120, required: true },
    { name: "unit", label: "Unit", value: part?.unit, max: 32, required: true },
    { name: "reorder_point", label: "Reorder point", value: part?.reorder ?? "0", max: 48, required: true },
  ]} />;
}
