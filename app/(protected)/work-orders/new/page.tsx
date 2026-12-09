import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { registryContext } from "../../registry-data";
import { OrderForm } from "../order-form";

export const metadata: Metadata = { title: "New work order" };

export default async function NewOrder() {
  const { canManage } = await registryContext();
  if (!canManage) notFound();
  return <>
    <Link href="/work-orders" className="text-muted-foreground underline">Work orders</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight">New work order</h1>
    <OrderForm />
  </>;
}
