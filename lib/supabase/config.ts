export const authCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production" };

export function publicSupabaseConfig(url: string | undefined, key: string | undefined) {
  if (!url || !key) return null;
  const endpoint = URL.parse(url);
  const loopback = endpoint && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if (!endpoint || endpoint.username || endpoint.password || endpoint.href !== endpoint.origin + "/"
    || (endpoint.protocol !== "https:" && !(loopback && endpoint.protocol === "http:"))) return null;

  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return { url, key };

  // Local and older projects may use a signed legacy anon JWT.
  const segments = key.split(".");
  if (segments.length !== 3 || segments.some(segment => !/^[A-Za-z0-9_-]+$/.test(segment))) return null;
  try {
    const claims = JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8"));
    return claims?.role === "anon" ? { url, key } : null;
  } catch {
    return null;
  }
}

export function supabaseConfig() {
  return publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
