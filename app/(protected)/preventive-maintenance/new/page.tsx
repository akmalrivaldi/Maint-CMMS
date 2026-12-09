import type { Metadata } from "next";
import Link from "next/link";
import { requirePMManager } from "../data";
import { PlanForm } from "../plan-form";

export const metadata: Metadata = { title: "New maintenance plan" };

export default async function NewPlan() {
  await requirePMManager();
  return <>
    <Link href="/preventive-maintenance" className="text-muted-foreground underline">Preventive maintenance</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight">New maintenance plan</h1>
    <PlanForm />
  </>;
}
