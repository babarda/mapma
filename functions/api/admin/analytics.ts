// Port of src/app/api/admin/analytics/route.ts.
import { getAnalyticsSummary } from "../../_lib/analytics";
import { isAdmin } from "../../_lib/db";
import type { Handler } from "../../_lib/env";
import { json, errMessage } from "../../_lib/http";
import { getUserIdFromRequest } from "../../_lib/supabase";

const ALLOWED_DAYS = new Set([7, 30, 90]);

export const onRequestGet: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  try {
    if (!(await isAdmin(env, userId))) return json({ error: "Admins only" }, { status: 403 });
    const requested = Number(new URL(request.url).searchParams.get("days") ?? 30);
    const days = ALLOWED_DAYS.has(requested) ? requested : 30;
    const summary = await getAnalyticsSummary(env, days);
    return json(summary);
  } catch (err) {
    return json({ error: errMessage(err, "Failed to load analytics") }, { status: 500 });
  }
};
