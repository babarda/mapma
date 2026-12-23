// Port of src/app/api/my-photos/route.ts.
import { listPhotosByUploader } from "../_lib/db";
import type { Handler } from "../_lib/env";
import { json } from "../_lib/http";
import { getUserIdFromRequest } from "../_lib/supabase";

export const onRequestGet: Handler = async ({ request, env }) => {
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) {
    return json({ error: "Sign in to view your contributions" }, { status: 401 });
  }
  const photos = await listPhotosByUploader(env, userId);
  return json({ photos });
};
