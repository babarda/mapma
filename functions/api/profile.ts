// Port of src/app/api/profile/route.ts.
import { displayNameSchema } from "../../src/lib/schemas";
import { getDisplayName, getUserRole, setDisplayName } from "../_lib/db";
import type { Handler } from "../_lib/env";
import { json } from "../_lib/http";
import { getUserIdFromRequest } from "../_lib/supabase";

export const onRequestGet: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  try {
    const [username, role] = await Promise.all([
      getDisplayName(env, userId),
      getUserRole(env, userId),
    ]);
    return json({ username, role });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load profile";
    return json({ error: message }, { status: 500 });
  }
};

export const onRequestPut: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) return json({ error: "Sign in required" }, { status: 401 });
  try {
    const parsed = displayNameSchema.safeParse(await request.json());
    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message ?? "Invalid display name" },
        { status: 400 },
      );
    }
    const username = await setDisplayName(env, userId, parsed.data.username);
    return json({ username });
  } catch (err) {
    const message =
      err instanceof Error && /duplicate key|unique/i.test(err.message)
        ? "That display name is already taken."
        : err instanceof Error
          ? err.message
          : "Failed to save display name";
    return json({ error: message }, { status: 500 });
  }
};
