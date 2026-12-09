import { RegistryForm, type Field } from "../registry-form";
import { moveStock } from "./actions";
import { newMovementKey } from "./data";
import { type MovementKind } from "./rules";

export function StockForm({ kind, part = null, order = null, choices, cancel }: {
  kind: MovementKind;
  part?: string | null;
  order?: string | null;
  choices?: { value: string; label: string }[];
  cancel: string;
}) {
  const labels = { receive: "Receive stock", issue: "Issue stock", adjust: "Adjust stock" };
  const fields: Field[] = [
    ...(choices ? [{ name: "part_id", label: "Part", required: true,
      options: [{ value: "", label: "Choose a part" }, ...choices] }] : []),
    { name: "quantity", label: kind === "adjust" ? "Adjustment quantity" : "Quantity", required: true, max: 48,
      hint: kind === "adjust" ? "Enter a positive number to add stock or a negative number to remove stock." : undefined },
    { name: "reason", label: "Reason", required: true, max: 500, type: "textarea" },
  ];
  return <RegistryForm action={moveStock.bind(null, kind, newMovementKey(), order, part)}
    fields={fields} cancel={cancel} submitLabel={labels[kind]} />;
}
