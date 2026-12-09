import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { registryContext } from "../../registry-data";
import { AssetForm } from "../asset-form";

export const metadata: Metadata = { title: "New asset" };

export default async function NewAsset() {
  const { canManage } = await registryContext();
  if (!canManage) notFound();
  return (
    <>
      <Link href="/assets" className="text-muted-foreground underline">Assets</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight">New asset</h1>
      <AssetForm />
    </>
  );
}
