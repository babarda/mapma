// Photos added, edited or withdrawn since the static pages were built. The map
// page holds the archive as it was at build time and asks this route for the
// rest, so a new photo shows without waiting for a rebuild. Read only.
import { listPhotoChanges } from "../_lib/db";
import type { Handler } from "../_lib/env";
import { errMessage, json } from "../_lib/http";

const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export const onRequestGet: Handler = async ({ request, env, waitUntil }) => {
  const at = Date.parse(new URL(request.url).searchParams.get("since") ?? "");
  if (!Number.isFinite(at) || at > Date.now() || at < Date.now() - MAX_AGE_MS) {
    return json({ error: "Invalid since" }, { status: 400 });
  }
  const since = new Date(at).toISOString();
  // One database read a minute per data centre, whatever the traffic.
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new URL(`/api/photo-changes?since=${encodeURIComponent(since)}`, request.url).toString();
  const hit = await cache?.match(key);
  if (hit) return hit;
  try {
    const res = json(await listPhotoChanges(env, since), {
      headers: { "cache-control": "public, max-age=60" },
    });
    if (cache) waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (err) {
    return json({ error: errMessage(err, "Read failed") }, { status: 500 });
  }
};
