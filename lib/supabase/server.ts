import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions, supabaseConfig } from "./config";
import type { Database } from "./database.types";

export async function serverSupabase(writable = false) {
  const store = await cookies();
  const config = supabaseConfig();
  if (!config) return null;

  return createServerClient<Database>(config.url, config.key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        if (writable) {
          for (const { name, value, options } of updates) store.set(name, value, options);
        }
      },
    },
  });
}
