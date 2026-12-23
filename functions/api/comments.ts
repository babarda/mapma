// Port of src/app/api/comments/route.ts.
import { commentSchema } from "../../src/lib/schemas";
import { getDisplayName, insertComment, listComments } from "../_lib/db";
import type { Handler } from "../_lib/env";
import { json, errMessage } from "../_lib/http";
import { checkComment, clientKey, recordComment } from "../_lib/rateLimit";
import { getUserIdFromRequest } from "../_lib/supabase";

// GET /api/comments?photoId=<uuid>: public list, oldest first.
export const onRequestGet: Handler = async ({ request, env }) => {
  const photoId = new URL(request.url).searchParams.get("photoId");
  if (!photoId) return json({ error: "photoId is required" }, { status: 400 });
  try {
    const comments = await listComments(env, photoId);
    return json({ comments });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to load comments") }, { status: 500 });
  }
};

// POST /api/comments: open to guests. Honeypot + rate limit guard spam.
export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const parsed = commentSchema.safeParse(await request.json());
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid comment" }, { status: 400 });
    }
    const { photoId, body, authorName, website } = parsed.data;

    if (website) return json({ comment: null, skipped: true });

    const userId = await getUserIdFromRequest(request, env);
    const key = clientKey(request, userId);
    const gate = checkComment(key);
    if (!gate.allowed) {
      return json(
        { error: gate.message, retryAfter: gate.retryAfter },
        { status: 429, headers: { "Retry-After": String(gate.retryAfter ?? 60) } },
      );
    }

    let name = authorName;
    if (userId) {
      const dn = await getDisplayName(env, userId).catch(() => null);
      if (dn) name = dn;
    }

    const comment = await insertComment(env, { photoId, authorId: userId, authorName: name, body });
    recordComment(key);
    return json({ comment });
  } catch (err) {
    return json({ error: errMessage(err, "Failed to post comment") }, { status: 500 });
  }
};
