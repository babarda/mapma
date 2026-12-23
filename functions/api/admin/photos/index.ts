// Port of src/app/api/admin/photos/route.ts.
import { isAdmin, listAllPhotos } from "../../../_lib/db";
import type { Handler } from "../../../_lib/env";
import { json, errMessage } from "../../../_lib/http";
import { getUserIdFromRequest } from "../../../_lib/supabase";

export const onRequestGet: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  try {
    if (!(await isAdmin(env, userId))) return json({ error: "Admins only" }, { status: 403 });
    const photos = await listAllPhotos(env);
    return json({ photos });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to load photos") }, { status: 500 });
  }
};
