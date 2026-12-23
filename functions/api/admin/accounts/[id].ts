// Port of src/app/api/admin/accounts/[id]/route.ts.
import { userRoleSchema } from "../../../../src/lib/schemas";
import { isAdmin, setUserRole } from "../../../_lib/db";
import type { Handler } from "../../../_lib/env";
import { json, errMessage } from "../../../_lib/http";
import { getUserIdFromRequest } from "../../../_lib/supabase";

export const onRequestPatch: Handler<"id"> = async ({ request, env, params }) => {
  const id = String(params.id);
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  try {
    if (!(await isAdmin(env, userId))) return json({ error: "Admins only" }, { status: 403 });

    const parsed = userRoleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid role" }, { status: 400 });
    }
    if (id === userId && parsed.data.role !== "admin") {
      return json({ error: "You can't remove your own admin role." }, { status: 400 });
    }
    const role = await setUserRole(env, id, parsed.data.role);
    return json({ role });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to update role") }, { status: 500 });
  }
};
