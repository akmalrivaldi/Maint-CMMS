import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { supabaseConfig } from "@/lib/supabase/config";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

const errors = new Map([
  ["input", "Enter a valid email address and password."],
  ["credentials", "The email address or password is incorrect."],
  ["membership", "Your account has no active workspace. Contact your workspace administrator."],
  ["unavailable", "Sign-in or workspace access is temporarily unavailable. Try again shortly."],
]);

export default async function Login({ searchParams }: {
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  const { reason } = await searchParams;
  const configured = Boolean(supabaseConfig());
  const message = !configured
    ? "Sign-in is unavailable until Supabase is configured."
    : typeof reason === "string" ? errors.get(reason) : undefined;

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8">
      <section aria-labelledby="sign-in-title" className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <p className="mb-4 flex items-center gap-2 font-semibold tracking-wide">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
            <Wrench size={16} aria-hidden="true" />
          </span>
          MAINT
        </p>
        <h1 id="sign-in-title" className="text-2xl font-semibold tracking-tight">Sign in</h1>
        {message && <p role="alert" className="mt-4 text-destructive">{message}</p>}
        {configured && (
          <form action={signIn} className="mt-6 grid gap-4">
            <label className="grid gap-1.5 font-medium">
              Email
              <input name="email" type="email" autoComplete="username" required maxLength={254}
                className="h-10 rounded-md border border-input px-3 font-normal" />
            </label>
            <label className="grid gap-1.5 font-medium">
              Password
              <input name="password" type="password" autoComplete="current-password" required maxLength={1024}
                className="h-10 rounded-md border border-input px-3 font-normal" />
            </label>
            <button type="submit" className="h-10 cursor-pointer rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90">
              Sign in
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
