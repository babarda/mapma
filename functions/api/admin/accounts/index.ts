// Port of src/app/api/admin/accounts/route.ts.
import { getUserRole, listAccounts } from "../../../_lib/db";
import type { Handler } from "../../../_lib/env";
import { json, errMessage } from "../../../_lib/http";
import { getUserIdFromRequest } from "../../../_lib/supabase";

export const onRequestGet: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });

  let role: string | null;
  try {
    role = await getUserRole(env, userId);
  } catch (err) {
    return json({ error: errMessage(err, "Failed to check role") }, { status: 500 });
  }
  if (role !== "admin") return json({ error: "Admins only" }, { status: 403 });

  try {
    const accounts = await listAccounts(env);
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const stats = {
      total: accounts.length,
      newThisWeek: accounts.filter((a) => now - new Date(a.createdAt).getTime() <= 7 * DAY).length,
      activeThisMonth: accounts.filter(
        (a) => a.lastSignInAt != null && now - new Date(a.lastSignInAt).getTime() <= 30 * DAY,
      ).length,
      contributors: accounts.filter((a) => a.photoCount > 0).length,
    };
    return json({ accounts, stats });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to load accounts") }, { status: 500 });
  }
};
