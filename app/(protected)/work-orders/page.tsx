import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageSize, registryContext } from "../registry-data";
import { primaryLink, secondaryLink } from "../registry-classes";
import { searchPattern } from "../registry-input";
import { listTechnicians, orderClock, orderDateTime } from "./data";
import { filtersInput, isOverdue, priorities, statusLabels, types } from "./rules";

import { StatusBadge } from "./status-badge";

export const metadata: Metadata = { title: "Work orders" };
const sorts = { newest: "Newest first", oldest: "Oldest first", due: "Due date", code: "Order code" };

export default async function WorkOrders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ db, workspaceId, timezone, canManage }, filters, technicians] = await Promise.all([
    registryContext(), searchParams.then(value => filtersInput.parse(value)), listTechnicians(),
  ]);
  const names = new Map(technicians.map(member => [member.user_id, member.profiles?.display_name]));
  const sortColumn = filters.sort === "code" ? "code" : filters.sort === "due" ? "due_at" : "created_at";
  let query = db.from("work_orders").select("id, code, title, status, type, priority, due_at, assignee_id, assets(name)", { count: "exact" })
    .eq("workspace_id", workspaceId).order(sortColumn, { ascending: filters.sort !== "newest", nullsFirst: false }).order("id");
  if (filters.q) {
    const pattern = searchPattern(filters.q);
    query = query.or(`code.imatch.${pattern},title.imatch.${pattern}`);
  }
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.assignee) query = query.eq("assignee_id", filters.assignee);

  const offset = (filters.page - 1) * pageSize;
  const { data, count, error } = await query.range(offset, offset + pageSize - 1);
  if (error && error.code !== "PGRST103") throw new Error("Could not load work orders.");
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  function href(page: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, page: page > 1 ? page : undefined })) {
      if (value && !(key === "sort" && value === "newest")) params.set(key, String(value));
    }
    return params.size ? `/work-orders?${params}` : "/work-orders";
  }
  if (filters.page > pages || (error?.code === "PGRST103" && filters.page > 1)) redirect(href(pages));

  const orders = data ?? [];
  const now = orderClock();
  const input = "mt-1 block min-h-9 w-full rounded-md border border-input bg-card px-2 text-sm font-normal";
  const fields = [
    { name: "status", label: "Status", value: filters.status, options: Object.entries(statusLabels) },
    { name: "type", label: "Type", value: filters.type, options: Object.entries(types) },
    { name: "priority", label: "Priority", value: filters.priority, options: Object.entries(priorities) },
    ...(canManage ? [{ name: "assignee", label: "Assignee", value: filters.assignee,
      options: technicians.map(member => [member.user_id, member.profiles?.display_name ?? "Workspace technician"]) }] : []),
    { name: "sort", label: "Sort by", value: filters.sort, options: Object.entries(sorts) },
  ];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Work orders</h1>
        {canManage && <Link href="/work-orders/new" className={primaryLink}>New work order</Link>}
      </div>
      <form action="/work-orders" method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="w-full text-xs font-semibold sm:w-48">Search
          <input name="q" placeholder="Code or title" maxLength={100} defaultValue={filters.q}
            className={`${input} placeholder:text-muted-foreground`} />
        </label>
        {fields.map(field => <div key={field.name} className="max-w-full sm:max-w-48">
          <label htmlFor={`filter-${field.name}`} className="text-xs font-semibold">{field.label}</label>
          <select id={`filter-${field.name}`} name={field.name} defaultValue={field.value ?? ""} className={input}>
            {field.name !== "sort" && <option value="">All</option>}
            {field.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>)}
        <button className={`${secondaryLink} cursor-pointer`}>Apply filters</button>
        {href(1) !== "/work-orders" && <Link href="/work-orders" className="self-center underline">Clear filters</Link>}
      </form>
      {!orders.length ? <p className="rounded-md border border-border bg-card p-4">No work orders match these filters.</p>
        : <section aria-label="Work order register" className="overflow-hidden rounded-lg border border-border bg-card">
          <div role="region" aria-label="Work order table" tabIndex={0} data-table-scroll className="overflow-x-auto">
            <Table className="min-w-[700px]">
              <TableHeader className="bg-muted"><TableRow>
                {["Work order", "Asset", "Type", "Priority", "Status", "Assignee", "Due"].map(label =>
                  <TableHead key={label} className="px-2 xl:px-4">{label}</TableHead>)}
              </TableRow></TableHeader>
              <TableBody>
                {orders.map(order => <TableRow key={order.id} className="last:border-b-0 [&>td]:px-2 xl:[&>td]:px-4">
                  <TableCell className="min-w-36 whitespace-normal wrap-anywhere">
                    <Link className="font-semibold text-primary underline-offset-2 hover:underline" href={`/work-orders/${order.id}`}>{order.title}</Link>
                    <span className="block font-mono text-xs text-muted-foreground">{order.code}</span>
                  </TableCell>
                  <TableCell className="whitespace-normal wrap-anywhere">{order.assets?.name ?? "—"}</TableCell>
                  <TableCell>{types[order.type]}</TableCell>
                  <TableCell>{priorities[order.priority]}</TableCell>
                  <TableCell><StatusBadge status={order.status} /></TableCell>
                  <TableCell className="whitespace-normal">{order.assignee_id ? names.get(order.assignee_id) ?? "Assigned" : "Unassigned"}</TableCell>
                  <TableCell className="whitespace-normal">
                    {order.due_at ? <time dateTime={order.due_at}>{orderDateTime(timezone).format(new Date(order.due_at))}</time> : "—"}
                    {isOverdue(order.status, order.due_at, now) && <span className="block text-xs font-semibold text-destructive">Overdue</span>}
                  </TableCell>
                </TableRow>)}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
            <p className="text-xs tabular-nums text-muted-foreground">{offset + 1}–{offset + orders.length} of {total} work orders</p>
            {(filters.page > 1 || filters.page < pages) && <nav aria-label="Work order pages" className="flex gap-2">
              {filters.page > 1 && <Link href={href(filters.page - 1)} className={secondaryLink}>Previous</Link>}
              {filters.page < pages && <Link href={href(filters.page + 1)} className={secondaryLink}>Next</Link>}
            </nav>}
          </div>
        </section>}
    </>
  );
}
