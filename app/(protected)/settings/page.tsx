import type { Metadata } from "next";
import { RegistryForm } from "../registry-form";
import { registryContext } from "../registry-data";
import { saveProfile, saveWorkspace } from "../team/actions";
import { roleNames, timezones } from "../team/rules";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [{ db, userId, role, name, timezone }, query] = await Promise.all([registryContext(), searchParams]);
  const { data: profile, error } = await db.from("profiles").select("display_name").eq("user_id", userId).single();
  if (error) throw new Error("Could not load your profile.");
  const confirmed = query.saved === "profile" ? "Profile saved." : query.saved === "workspace" ? "Workspace settings saved." : null;
  const zones = timezones.includes(timezone) ? timezones : [timezone, ...timezones];
  return <>
    <h1 className="mb-4 text-2xl font-semibold tracking-tight">Settings</h1>
    {confirmed && <p role="status" className="mb-4 rounded-md bg-accent px-3 py-2">{confirmed}</p>}
    <section aria-labelledby="profile-title" className="mb-6">
      <h2 id="profile-title" className="mb-2 font-semibold">Profile</h2>
      <RegistryForm action={saveProfile} cancel="/overview" submitLabel="Save profile" fields={[
        { name: "display_name", label: "Display name", required: true, max: 120, value: profile.display_name },
      ]} />
    </section>
    <section aria-labelledby="workspace-title">
      <h2 id="workspace-title" className="mb-2 font-semibold">Workspace</h2>
      {role === "admin" ? <RegistryForm action={saveWorkspace} cancel="/overview" submitLabel="Save workspace" fields={[
        { name: "name", label: "Workspace name", max: 120, required: true, value: name },
        { name: "timezone", label: "Workspace timezone", required: true, value: timezone, options: zones.map(zone => ({ value: zone, label: zone })),
          hint: "Applies to reports, schedules, work order due times, and timestamps. Stored times stay unchanged." },
      ]} /> : <dl className="max-w-2xl space-y-3 rounded-lg border border-border bg-card p-4">
        <div><dt className="text-xs text-muted-foreground">Workspace name</dt><dd className="wrap-anywhere">{name}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Workspace timezone</dt><dd>{timezone}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Your role</dt><dd>{roleNames[role]}</dd></div>
      </dl>}
    </section>
  </>;
}
