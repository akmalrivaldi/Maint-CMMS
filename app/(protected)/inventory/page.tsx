import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { registryContext, pageSize } from "../registry-data";
import { primaryLink, secondaryLink } from "../registry-classes";
import { searchPattern } from "../registry-input";
import { partFields } from "./data";
import { inventoryFilters } from "./rules";

export const metadata: Metadata = { title: "Inventory" };

export default async function Inventory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ db, workspaceId, canManage }, params] = await Promise.all([registryContext(), searchParams]);
  const filter = inventoryFilters.parse(params);
  let query = db.from("parts").select(partFields, { count: "exact" }).eq("workspace_id", workspaceId).order("code").order("id");
  query = filter.status === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (filter.status === "low") query = query.eq("low_stock", true);
  if (filter.q) {
    const pattern = searchPattern(filter.q);
    query = query.or(`code.imatch.${pattern},name.imatch.${pattern}`);
  }
  const offset = (filter.page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);

  const url = (page: number) => {
    const next = new URLSearchParams();
    if (filter.q) next.set("q", filter.q);
    if (filter.status !== "active") next.set("status", filter.status);
    if (page > 1) next.set("page", String(page));
    return "/inventory" + (next.size ? `?${next}` : "");
  };
  if (error?.code === "PGRST103" && filter.page > 1) redirect(url(1));
  if (error) throw new Error("Could not load parts.");
  const input = "mt-1 block min-h-9 w-full rounded-md border border-input bg-card px-2 text-sm font-normal";
  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
      {canManage && <Link href="/inventory/new" className={primaryLink}>New part</Link>}
    </div>
    <form method="get" action="/inventory" className="mb-4 flex flex-wrap items-end gap-3">
      <label className="w-full text-xs font-semibold sm:w-48">Search
        <input name="q" maxLength={100} defaultValue={filter.q} placeholder="Code or name" className={`${input} placeholder:text-muted-foreground`} />
      </label>
      <div><label htmlFor="inventory-filter" className="text-xs font-semibold">Stock filter</label>
        <select id="inventory-filter" name="status" defaultValue={filter.status} className={input}>
          <option value="active">Active parts</option><option value="low">Low stock</option><option value="archived">Archived</option>
        </select>
      </div>
      <button className={`${secondaryLink} cursor-pointer`}>Apply filters</button>
      {url(1) !== "/inventory" && <Link href="/inventory" className="self-center underline">Clear filters</Link>}
    </form>
    {data.length ? <section aria-label="Spare parts" className="overflow-hidden rounded-lg border border-border bg-card">
      <div role="region" aria-label="Parts table" tabIndex={0} data-table-scroll className="overflow-x-auto">
        <Table className="min-w-[480px]">
          <TableHeader className="bg-muted"><TableRow>
            <TableHead>Part</TableHead><TableHead>Unit</TableHead><TableHead className="text-right">On hand</TableHead>
            <TableHead className="text-right">Reorder point</TableHead><TableHead>Status</TableHead>
          </TableRow></TableHeader>
          <TableBody>{data.map(part => <TableRow key={part.id} className="last:border-b-0">
            <TableCell className="whitespace-normal wrap-anywhere">
              <Link href={`/inventory/${part.id}`} className="font-semibold text-primary hover:underline">{part.name}</Link>
              <span className="block font-mono text-xs text-muted-foreground">{part.code}</span>
            </TableCell>
            <TableCell>{part.unit}</TableCell>
            <TableCell className="text-right tabular-nums">{part.quantity}</TableCell>
            <TableCell className="text-right tabular-nums">{part.reorder}</TableCell>
            <TableCell>{part.archived_at ? "Archived" : part.low_stock
              ? <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Low stock</span> : "In stock"}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <span className="text-xs tabular-nums text-muted-foreground">{offset + 1}–{offset + data.length} of {count ?? 0} parts</span>
        {(filter.page > 1 || offset + data.length < (count ?? 0)) && <nav aria-label="Parts pages" className="flex gap-2">
          {filter.page > 1 && <Link href={url(filter.page - 1)} className={secondaryLink}>Previous</Link>}
          {offset + data.length < (count ?? 0) && <Link href={url(filter.page + 1)} className={secondaryLink}>Next</Link>}
        </nav>}
      </div>
    </section> : <p className="rounded-md border border-border bg-card p-4 text-muted-foreground">
      {filter.status === "low" ? "No low-stock parts match these filters." : "No parts match these filters."}
    </p>}
  </>;
}
