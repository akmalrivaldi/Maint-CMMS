import assert from "node:assert/strict";
import { test } from "node:test";
import { publicSupabaseConfig } from "./config.ts";

const legacy = role => "header." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".signature";
const hosted = "https://demo.supabase.example";
const local = "http://127.0.0.1:54321";
const publishable = "sb_publishable_synthetic";

test("Auth accepts publishable or legacy anon credentials and rejects privileged keys", () => {
  assert.deepEqual(publicSupabaseConfig(hosted, publishable), { url: hosted, key: publishable });
  assert.deepEqual(publicSupabaseConfig(local, legacy("anon")), { url: local, key: legacy("anon") });
  for (const key of ["sb_secret_synthetic", legacy("service_role"), legacy("authenticated"), "invalid"]) {
    assert.equal(publicSupabaseConfig(hosted, key), null);
  }
});

test("Auth permits plain HTTP only on loopback and rejects URLs containing credentials", () => {
  for (const url of ["http://demo.supabase.example", "https://user:password@demo.supabase.example", "https://demo.supabase.example/path"]) {
    assert.equal(publicSupabaseConfig(url, publishable), null);
  }
  assert.ok(publicSupabaseConfig("http://[::1]:54321", publishable));
});
