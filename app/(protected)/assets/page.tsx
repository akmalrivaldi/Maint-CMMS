import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { criticalities, listLocations, pageSize, registryContext, statuses } from "../registry-data";
import { assetFilters, searchPattern } from "../registry-input";
import { primaryLink, secondaryLink } from "../registry-classes";

export const metadata: Metadata = { title: "Assets" };

export default async function Assets({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = assetFilters.parse(params);
  const [{ db, workspaceId, canManage }, locations] = await Promise.all([registryContext(), listLocations()]);
  let query = db.from("assets").select("id, code, name, criticality, status, archived_at, locations(name)", { count: "exact" })
    .eq("workspace_id", workspaceId).order("code").order("id");
  query = filters.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (filters.q) {
    const pattern = searchPattern(filters.q);
    query = query.or(`code.imatch.${pattern},name.imatch.${pattern}`);
  }
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.criticality) query = query.eq("criticality", filters.criticality);
  if (filters.location) query = query.eq("location_id", filters.location);

  const offset = (filters.page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error("Could not load assets.");

  function pageHref(page: number) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, page: page === 1 ? undefined : String(page) })) {
      if (value) next.set(key, String(value));
    }
    return next.size ? `/assets?${next}` : "/assets";
  }

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (filters.page > pages || (error?.code === "PGRST103" && filters.page > 1)) redirect(pageHref(pages));

  const assets = data ?? [];
  const hasActiveLocation = locations.some(({ archived_at }) => !archived_at);
  const input = "mt-1 block min-h-9 w-full rounded-md border border-input bg-card px-2 text-sm font-normal";
  return (
    <>
      {params.session === "signout-error" && <p role="alert" className="mb-4 text-destructive">Sign-out failed. Try again.</p>}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Assets</h1>
        {canManage && hasActiveLocation && <Link href="/assets/new" className={primaryLink}>New asset</Link>}
      </div>
      <form method="get" action="/assets" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="w-full text-xs font-semibold sm:w-48">Search
          <input name="q" placeholder="Code or name" maxLength={100} defaultValue={filters.q} className={`${input} placeholder:text-muted-foreground`} />
        </label>
        <label className="text-xs font-semibold">Status
          <select name="status" aria-label="Status" defaultValue={filters.status ?? ""} className={input}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold">Criticality
          <select name="criticality" aria-label="Criticality" defaultValue={filters.criticality ?? ""} className={input}>
            <option value="">All levels</option>
            {Object.entries(criticalities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="max-w-full text-xs font-semibold sm:max-w-48">Location
          <select name="location" aria-label="Location" defaultValue={filters.location ?? ""} className={input}>
            <option value="">All locations</option>
            {locations.map(({ id, name, code }) => <option key={id} value={id}>{name} ({code})</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold">Records
          <select name="archived" aria-label="Records" defaultValue={filters.archived ?? ""} className={input}>
            <option value="">Active</option><option value="1">Archived</option>
          </select>
        </label>
        <button className={`${secondaryLink} cursor-pointer`}>Apply filters</button>
        {(filters.q || filters.status || filters.criticality || filters.location || filters.archived) && <Link href="/assets" className="self-center underline">Clear filters</Link>}
      </form>
      {!assets.length ? (
        <div className="rounded-md border border-border bg-card p-4">
          <p>{filters.archived ? "No archived assets match these filters." : "No active assets match these filters."}</p>
          {!hasActiveLocation && canManage && <Link href="/locations?new=1" className="mt-2 inline-block underline">Create a location</Link>}
        </div>
      ) : (
        <section aria-label="Asset registry" className="overflow-hidden rounded-lg border border-border bg-card">
          <div role="region" aria-label="Asset table" tabIndex={0} data-table-scroll className="overflow-x-auto">
            <Table className="min-w-[570px]">
              <TableHeader className="bg-muted"><TableRow>
                {["Asset", "Location", "Criticality", "Status"].map((label) => <TableHead key={label}>{label}</TableHead>)}
              </TableRow></TableHeader>
              <TableBody>
                {assets.map((asset) => (
                  <TableRow key={asset.id} className="last:border-b-0">
                    <TableCell className="whitespace-normal wrap-anywhere">
                      <Link className="font-semibold text-primary underline-offset-2 hover:underline" href={`/assets/${asset.id}`}>{asset.name}</Link>
                      <span className="block font-mono text-xs text-muted-foreground">{asset.code}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-anywhere">{asset.locations?.name ?? "—"}</TableCell>
                    <TableCell>{criticalities[asset.criticality as keyof typeof criticalities]}</TableCell>
                    <TableCell>{asset.archived_at ? "Archived" : statuses[asset.status as keyof typeof statuses]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
            <p className="text-xs tabular-nums text-muted-foreground">{offset + 1}–{offset + assets.length} of {total} assets</p>
            <nav aria-label="Asset pages" className="flex gap-2">
              {filters.page > 1 && <Link className={secondaryLink} href={pageHref(filters.page - 1)}>Previous</Link>}
              {filters.page < pages && <Link className={secondaryLink} href={pageHref(filters.page + 1)}>Next</Link>}
            </nav>
          </div>
        </section>
      )}
    </>
  );
}
