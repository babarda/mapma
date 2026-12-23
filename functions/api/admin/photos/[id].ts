// Port of src/app/api/admin/photos/[id]/route.ts. revalidateTag("photos") is
// replaced by a GitHub repository_dispatch "rebuild" (skipped when no token).
import { adminPhotoUpdateSchema } from "../../../../src/lib/schemas";
import {
  deletePhotoById,
  invalidateArchiveSnapshot,
  isAdmin,
  requestRebuild,
  updatePhotoAdmin,
} from "../../../_lib/db";
import type { Env, Handler } from "../../../_lib/env";
import { json, errMessage } from "../../../_lib/http";
import { getUserIdFromRequest } from "../../../_lib/supabase";

async function requireAdmin(req: Request, env: Env): Promise<string | Response> {
  const userId = await getUserIdFromRequest(req, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  if (!(await isAdmin(env, userId))) return json({ error: "Admins only" }, { status: 403 });
  return userId;
}

export const onRequestPatch: Handler<"id"> = async ({ request, env, params, waitUntil }) => {
  const guard = await requireAdmin(request, env);
  if (guard instanceof Response) return guard;
  try {
    const parsed = adminPhotoUpdateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid update" }, { status: 400 });
    }
    const photo = await updatePhotoAdmin(env, String(params.id), parsed.data);
    if (!photo) return json({ error: "Photo not found" }, { status: 404 });
    await invalidateArchiveSnapshot(env);
    waitUntil(requestRebuild(env));
    return json({ photo });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to update photo") }, { status: 500 });
  }
};

export const onRequestDelete: Handler<"id"> = async ({ request, env, params, waitUntil }) => {
  const guard = await requireAdmin(request, env);
  if (guard instanceof Response) return guard;
  try {
    await deletePhotoById(env, String(params.id));
    await invalidateArchiveSnapshot(env);
    waitUntil(requestRebuild(env));
    return json({ ok: true });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to delete photo") }, { status: 500 });
  }
};
