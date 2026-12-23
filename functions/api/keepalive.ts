// Port of src/app/api/keepalive/route.ts. One tiny read keeps the free
// Supabase project out of its 7-day inactivity pause. Pages has no cron: a
// scheduled GitHub workflow (or any pinger) calls GET /api/keepalive daily.
import { getSupabaseAdmin } from "../_lib/supabase";
import type { Handler } from "../_lib/env";
import { json, errMessage } from "../_lib/http";

export const onRequestGet: Handler = async ({ env }) => {
  const sb = getSupabaseAdmin(env);
  if (!sb) return json({ ok: true, db: false });
  try {
    const { error } = await sb.from("photos").select("id").limit(1);
    if (error) throw error;
    return json({ ok: true, db: true });
  } catch (err) {
    return json({ ok: false, error: errMessage(err, "error") }, { status: 500 });
  }
};
