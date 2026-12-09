import { cache } from "react";
import { redirect } from "next/navigation";
import { serverSupabase } from "./server";

export const requireWorkspace = cache(async () => {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");

  const { data, error: authError } = await supabase.auth.getUser();
  if (!data.user) {
    if (authError?.name === "AuthRetryableFetchError") redirect("/login?reason=unavailable");
    redirect("/login");
  }

  const { data: member, error } = await supabase
    .from("memberships")
    .select("workspace_id, role, workspaces(name, timezone)")
    .eq("user_id", data.user.id)
    .eq("active", true)
    .order("created_at")
    .order("workspace_id")
    .limit(1)
    .maybeSingle();

  if (error) redirect("/login?reason=unavailable");
  if (!member?.workspaces) redirect("/login?reason=membership");

  return { userId: data.user.id, workspaceId: member.workspace_id, role: member.role, name: member.workspaces.name, timezone: member.workspaces.timezone };
});
