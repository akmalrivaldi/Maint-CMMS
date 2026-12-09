"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
});

export async function signIn(formData: FormData) {
  const parsed = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) redirect("/login?reason=input");

  const supabase = await serverSupabase(true);
  if (!supabase) redirect("/login");

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    redirect(error.code === "invalid_credentials" || error.code === "email_not_confirmed"
      ? "/login?reason=credentials"
      : "/login?reason=unavailable");
  }

  redirect("/overview");
}

export async function signOut() {
  const supabase = await serverSupabase(true);
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error && error.name !== "AuthSessionMissingError") redirect("/overview?session=signout-error");
  }
  redirect("/login");
}
