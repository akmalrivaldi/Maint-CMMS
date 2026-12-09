import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageSize, registryContext } from "../registry-data";
import { primaryLink, secondaryLink } from "../registry-classes";
import { RegistryForm } from "../registry-form";
import { localTimeLabel } from "../reporting/data";
import { addMember, saveMembership } from "./actions";
import { roleNames, roleOptions } from "./rules";

export const metadata: Metadata = { title: "Team" };

export default async function Team({ searchParams }: {
  searchParams: Promise<{ add?: string; edit?: string; page?: string; history?: string }>;
}) {
  const [{ db, workspaceId, role, userId, timezone }, query] = await Promise.all([registryContext(), searchParams]);
  const admin = role === "admin";
  if ((query.add || query.edit) && !admin) notFound();
  if (query.add === "1") return <>
    <Link href="/team" className="text-muted-foreground underline">Team</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight">Add existing member</h1>
    <RegistryForm action={addMember} cancel="/team" submitLabel="Add member" fields={[
      { name: "email", label: "Existing account email", type: "email", max: 254, required: true },
      { name: "initial_name", label: "Display name", max: 120, hint: "Required only if the account has no profile." },
      { name: "role", label: "Role", options: roleOptions, value: "technician" },
    ]} />
  </>;

  if (query.edit) {
    if (!z.uuid().safeParse(query.edit).success) notFound();
    const { data: member, error } = await db.from("memberships").select("user_id,role,active,revision,profiles(display_name)")
      .eq("workspace_id", workspaceId).eq("user_id", query.edit).maybeSingle();
    if (error) throw new Error("Could not load this membership.");
    if (!member) notFound();
    return <>
      <Link href="/team" className="text-muted-foreground underline">Team</Link>
      <h1 className="my-4 text-2xl font-semibold tracking-tight wrap-anywhere">Edit {member.profiles?.display_name ?? "membership"}</h1>
      <RegistryForm action={saveMembership.bind(null, member.user_id, member.revision)} cancel="/team" submitLabel="Save membership" fields={[
        { name: "role", label: "Role", options: roleOptions, value: member.role },
        { name: "status", label: "Access", value: member.active ? "active" : "inactive", options: [
          { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" },
        ], hint: "Inactive members lose workspace access. Their assignments and history are retained." },
      ]} />
    </>;
  }

  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const historyPage = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.history);
  const offset = (page - 1) * pageSize;
  const historyOffset = (historyPage - 1) * pageSize;
  const [members, workloads, history] = await Promise.all([
    db.from("memberships").select("user_id,role,active,profiles(display_name)", { count: "exact" })
      .eq("workspace_id", workspaceId).order("active", { ascending: false }).order("user_id").range(offset, offset + pageSize - 1),
    db.rpc("team_workload", { target_workspace: workspaceId }),
    admin ? db.from("membership_changes").select("*", { count: "exact" }).eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false }).order("id").range(historyOffset, historyOffset + pageSize - 1) : null,
  ]);
  if (members.error?.code === "PGRST103" || history?.error?.code === "PGRST103") {
    if (page > 1 || historyPage > 1) redirect("/team");
  }
  if (members.error || workloads.error || history?.error) throw new Error("Could not load the team.");
  const counts = new Map(workloads.data.map(row => [row.assignee_id, row.total]));
  const ids = [...new Set(history?.data?.flatMap(row => [row.actor_id, row.member_id]))];
  const people = ids.length ? await db.from("profiles").select("user_id,display_name").in("user_id", ids) : null;
  if (people?.error) throw new Error("Could not load membership history.");
  const names = new Map(people?.data?.map(row => [row.user_id, row.display_name]));

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
      {admin && <Link href="/team?add=1" className={primaryLink}>Add existing member</Link>}
    </div>
    <p className="mb-3 text-sm text-muted-foreground">{role === "technician" ? "Your membership and assigned workload." : "Open assignments include all nonterminal work orders."}</p>
    <section aria-label="Workspace members" className="overflow-hidden rounded-lg border border-border bg-card">
      <div role="region" aria-label="Members table" tabIndex={0} data-table-scroll className="overflow-x-auto">
        <Table className="min-w-[460px]"><TableHeader className="bg-muted"><TableRow>
          <TableHead>Member</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead>
          <TableHead className="text-right">Open assignments</TableHead>{admin && <TableHead>Action</TableHead>}
        </TableRow></TableHeader><TableBody>
          {members.data.map(member => <TableRow key={member.user_id} className="last:border-b-0">
            <TableCell className="whitespace-normal font-medium wrap-anywhere">
              {member.profiles?.display_name ?? "Workspace member"}{member.user_id === userId && " (you)"}
            </TableCell>
            <TableCell>{roleNames[member.role]}</TableCell><TableCell>{member.active ? "Active" : "Inactive"}</TableCell>
            <TableCell className="text-right tabular-nums">{counts.get(member.user_id) ?? 0}</TableCell>
            {admin && <TableCell><Link href={`/team?edit=${member.user_id}`} className={secondaryLink}
              aria-label={`Edit ${member.profiles?.display_name ?? "member"}`}>Edit</Link></TableCell>}
          </TableRow>)}
        </TableBody></Table>
      </div>
      {(page > 1 || offset + members.data.length < (members.count ?? 0)) &&
        <nav aria-label="Team pages" className="flex gap-2 border-t border-border p-3">
          {page > 1 && <Link href={`/team?page=${page - 1}`} className={secondaryLink}>Previous</Link>}
          {offset + members.data.length < (members.count ?? 0) && <Link href={`/team?page=${page + 1}`} className={secondaryLink}>Next</Link>}
        </nav>}
    </section>
    {history && <section id="member-history" aria-labelledby="member-history-title" className="mt-4 rounded-lg border border-border bg-card p-4">
      <h2 id="member-history-title" className="font-semibold">Membership history</h2>
      {history.data.length ? <ol className="mt-2 divide-y divide-border">
        {history.data.map(change => <li key={change.id} className="py-2 wrap-anywhere">
          <p>{names.get(change.member_id) ?? "Workspace member"} · {change.previous_role
            ? `${roleNames[change.previous_role]} (${change.previous_active ? "active" : "inactive"}) → `
            : "Added as "}{roleNames[change.role]} ({change.active ? "active" : "inactive"})</p>
          <p className="mt-1 text-xs text-muted-foreground">{names.get(change.actor_id) ?? "Workspace admin"} · {localTimeLabel(change.created_at, timezone)}</p>
        </li>)}
      </ol> : <p className="mt-2 text-muted-foreground">No membership changes recorded.</p>}
      {(historyPage > 1 || historyOffset + history.data.length < (history.count ?? 0)) &&
        <nav aria-label="Membership history pages" className="mt-3 flex gap-2">
          {historyPage > 1 && <Link href={`/team?history=${historyPage - 1}#member-history`} className={secondaryLink}>Newer changes</Link>}
          {historyOffset + history.data.length < (history.count ?? 0) &&
            <Link href={`/team?history=${historyPage + 1}#member-history`} className={secondaryLink}>Earlier changes</Link>}
        </nav>}
    </section>}
  </>;
}
