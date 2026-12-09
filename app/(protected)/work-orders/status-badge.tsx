import { statusLabels } from "./rules";

const tones: Record<keyof typeof statusLabels, string> = {
  open: "bg-slate-100 text-slate-700",
  in_progress: "bg-emerald-100 text-emerald-900",
  on_hold: "bg-amber-100 text-amber-900",
  review: "bg-blue-100 text-blue-900",
  completed: "bg-green-100 text-green-900",
  cancelled: "bg-zinc-100 text-zinc-700",
};

export function StatusBadge({ status }: { status: keyof typeof statusLabels }) {
  return <span className={`inline-block whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${tones[status]}`}>
    {statusLabels[status]}
  </span>;
}
