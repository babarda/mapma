// Port of src/app/api/photos/route.ts. sharp does not run on Workers: the
// browser now sends "main" (1600 px JPEG) and "thumb" (400x300 JPEG) beside
// the original "file". Without them the original is stored as both, as
// agreed for the move. Same keys, same row, same snapshot drop.
import { publishMetaSchema } from "../../src/lib/schemas";
import { insertPhoto, invalidateArchiveSnapshot, isAdmin, listVerifiedPhotos } from "../_lib/db";
import { hasSupabase, type Handler } from "../_lib/env";
import { json, errMessage } from "../_lib/http";
import { checkPublish, clientKey, recordPublish } from "../_lib/rateLimit";
import { putImage } from "../_lib/storage";
import { getUserIdFromRequest } from "../_lib/supabase";

const MAX_BYTES = 12 * 1024 * 1024;

export const onRequestGet: Handler = async ({ env }) => {
  const photos = await listVerifiedPhotos(env);
  return json({ photos });
};

function asImage(v: FormDataEntryValue | null): File | null {
  return v instanceof File && v.type.startsWith("image/") && v.size > 0 ? v : null;
}

export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const userId = await getUserIdFromRequest(request, env);
    if (hasSupabase(env) && !userId) {
      return json({ error: "Sign in to publish" }, { status: 401 });
    }

    const key = clientKey(request, userId);
    const admin = userId ? await isAdmin(env, userId) : false;
    const gate = admin ? { allowed: true as const } : checkPublish(key);
    if (!gate.allowed) {
      return json(
        { error: gate.message, retryAfter: gate.retryAfter },
        { status: 429, headers: { "Retry-After": String(gate.retryAfter ?? 60) } },
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const metaRaw = form.get("meta");

    if (!(file instanceof File) || !file.type.startsWith("image/")) {
      return json({ error: "Valid image required" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return json({ error: "Image too large (max 12MB)" }, { status: 413 });
    }
    if (typeof metaRaw !== "string") {
      return json({ error: "Missing metadata" }, { status: 400 });
    }

    const parsed = publishMetaSchema.safeParse(JSON.parse(metaRaw));
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid metadata" }, { status: 400 });
    }
    const meta = parsed.data;

    const mainFile = asImage(form.get("main")) ?? file;
    const thumbFile = asImage(form.get("thumb")) ?? file;
    if (mainFile.size > MAX_BYTES || thumbFile.size > MAX_BYTES) {
      return json({ error: "Image too large (max 12MB)" }, { status: 413 });
    }

    const id = crypto.randomUUID();
    // Keys stay photos/<id>.jpg and photos/<id>_thumb.jpg as on Vercel.
    const imageUrl = await putImage(
      env,
      `photos/${id}.jpg`,
      await mainFile.arrayBuffer(),
      mainFile === file ? file.type : "image/jpeg",
    );
    const thumbnailUrl = await putImage(
      env,
      `photos/${id}_thumb.jpg`,
      await thumbFile.arrayBuffer(),
      thumbFile === file ? file.type : "image/jpeg",
    );

    const photo = await insertPhoto(env, {
      title: meta.title,
      description: meta.description,
      imageUrl,
      thumbnailUrl,
      lng: meta.lng,
      lat: meta.lat,
      city: meta.city,
      region: meta.region,
      year: meta.year,
      yearApproximate: meta.yearApproximate,
      categories: meta.categories,
      tags: meta.tags,
      source: meta.source,
      aiConfidence: meta.aiConfidence,
      uploaderId: userId,
    });
    await invalidateArchiveSnapshot(env);

    recordPublish(key);
    return json({ photo });
  } catch (err) {
    return json({ error: errMessage(err, "Publish failed") }, { status: 500 });
  }
};
