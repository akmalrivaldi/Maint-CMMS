import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveRecord, saveLocation } from "../registry-actions";
import { primaryLink, secondaryLink } from "../registry-classes";
import { listLocations, registryContext } from "../registry-data";
import { ArchiveForm, RegistryForm } from "../registry-form";
import { recordId } from "../registry-input";

export const metadata: Metadata = { title: "Locations" };

type Node = Awaited<ReturnType<typeof listLocations>>[number];

function LocationTree({ childrenByParent, nodes, editable, depth = 0 }: {
  childrenByParent: Map<string | null, Node[]>;
  nodes: Node[];
  editable: boolean;
  depth?: number;
}) {
  return (
    <ul className={depth > 0 && depth <= 5 ? "ml-4 border-l border-border pl-2" : undefined}>
      {nodes.map((location) => {
        const children = childrenByParent.get(location.id);
        const assetCount = location.assets[0]?.count ?? 0;
        return <li key={location.id}>
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
            <div className="min-w-0">
              <p className="font-medium wrap-anywhere">{location.name}</p>
              <p className="font-mono text-xs text-muted-foreground wrap-anywhere">{location.code}</p>
            </div>
            <div className="flex items-center gap-3">
              {assetCount > 0 ? (
                <Link href={`/assets?location=${location.id}`} className="text-xs tabular-nums underline">{assetCount} {assetCount === 1 ? "asset" : "assets"}</Link>
              ) : <span className="text-xs tabular-nums text-muted-foreground">0 assets</span>}
              {editable && <Link href={`/locations?edit=${location.id}`} aria-label={`Edit ${location.name}`} className={secondaryLink}>Edit</Link>}
            </div>
          </div>
          {children && <LocationTree childrenByParent={childrenByParent} nodes={children} editable={editable} depth={depth + 1} />}
        </li>;
      })}
    </ul>
  );
}

export default async function Locations({ searchParams }: {
  searchParams: Promise<{ new?: string; edit?: string; archived?: string }>;
}) {
  const [{ canManage }, locations, query] = await Promise.all([registryContext(), listLocations(), searchParams]);
  const editing = query.edit !== undefined;
  const creating = query.new === "1";
  if (creating || editing) {
    if (!canManage || (editing && !recordId.safeParse(query.edit).success)) notFound();
    const location = editing ? locations.find(({ id, archived_at }) => id === query.edit && !archived_at) : undefined;
    if (editing && !location) notFound();
    return (
      <>
        <Link href="/locations" className="text-muted-foreground underline">Locations</Link>
        <h1 className="my-4 text-2xl font-semibold tracking-tight">{location ? `Edit ${location.name}` : "New location"}</h1>
        <RegistryForm action={saveLocation.bind(null, location?.id ?? null)} cancel="/locations" fields={[
          { name: "code", label: "Location code", value: location?.code, max: 40, required: true },
          { name: "name", label: "Location name", value: location?.name, max: 120, required: true },
          { name: "parent_id", label: "Parent location", value: location?.parent_id,
            options: [{ value: "", label: "No parent" }, ...locations
              .filter(({ id, archived_at }) => id !== location?.id && !archived_at)
              .map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }))] },
        ]} />
        {location && <ArchiveForm action={archiveRecord.bind(null, "location", location.id)} kind="location" />}
      </>
    );
  }

  const archived = query.archived === "1";
  const visible = locations.filter(({ archived_at }) => Boolean(archived_at) === archived);
  const ids = new Set(visible.map(({ id }) => id));
  const childrenByParent = new Map<string | null, Node[]>();
  for (const location of visible) {
    const parent = location.parent_id && ids.has(location.parent_id) ? location.parent_id : null;
    const siblings = childrenByParent.get(parent) ?? [];
    siblings.push(location);
    childrenByParent.set(parent, siblings);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Locations</h1>
        {canManage && <Link href="/locations?new=1" className={primaryLink}>New location</Link>}
      </div>
      <nav aria-label="Location records" className="mb-4 flex gap-2">
        <Link href="/locations" aria-current={archived ? undefined : "page"} className={secondaryLink}>Active</Link>
        <Link href="/locations?archived=1" aria-current={archived ? "page" : undefined} className={secondaryLink}>Archived</Link>
      </nav>
      <section aria-label={archived ? "Archived locations" : "Location hierarchy"} className="overflow-hidden rounded-lg border border-border bg-card">
        {visible.length ? <LocationTree childrenByParent={childrenByParent} nodes={childrenByParent.get(null) ?? []} editable={canManage && !archived} />
          : <p className="p-4 text-muted-foreground">No {archived ? "archived" : "active"} locations.</p>}
      </section>
    </>
  );
}
