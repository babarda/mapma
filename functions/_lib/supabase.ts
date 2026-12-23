import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { hasSupabase, type Env } from "./env";

// Service-role client (port of src/lib/supabase/server.ts getSupabaseAdmin).
// Workers have no Next data cache, so plain fetch is already uncached.
export function getSupabaseAdmin(env: Env): SupabaseClient | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// Port of src/lib/auth.ts: the user id from the Bearer token, or null.
export async function getUserIdFromRequest(req: Request, env: Env): Promise<string | null> {
  if (!hasSupabase(env)) return null;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const sb = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL as string,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data, error } = await sb.auth.getUser(token);
  if (error) return null;
  return data.user?.id ?? null;
}
