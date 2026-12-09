import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { registryContext } from "../../registry-data";
import { PartForm } from "../part-form";

export const metadata: Metadata = { title: "New spare part" };

export default async function NewPart() {
  if (!(await registryContext()).canManage) notFound();
  return <>
    <Link href="/inventory" className="text-muted-foreground underline">Inventory</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight">New spare part</h1>
    <PartForm />
  </>;
}
