// Port of src/app/api/analyze/route.ts.
import { json, errMessage } from "../_lib/http";
import type { Handler } from "../_lib/env";
import { analyzeImage } from "../_lib/gemini";
import { checkAnalyze, clientKey, recordVerdict } from "../_lib/rateLimit";
import { getUserIdFromRequest } from "../_lib/supabase";

const MAX_BYTES = 12 * 1024 * 1024; // 12MB

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

// POST multipart/form-data with field `file` (image). Returns AI suggestions.
export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const userId = await getUserIdFromRequest(request, env);
    const key = clientKey(request, userId);

    const gate = checkAnalyze(key);
    if (!gate.allowed) {
      return json(
        { error: gate.message, retryAfter: gate.retryAfter },
        { status: 429, headers: { "Retry-After": String(gate.retryAfter ?? 60) } },
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return json({ error: "No image provided" }, { status: 400 });
    }
    if (!file.type.startsWith("image/")) {
      return json({ error: "File must be an image" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return json({ error: "Image too large (max 12MB)" }, { status: 413 });
    }

    const base64 = toBase64(await file.arrayBuffer());
    const suggestion = await analyzeImage(env, base64, file.type);

    const tracking = recordVerdict(key, suggestion.accepted);
    return json({ ...suggestion, ...tracking });
  } catch (err) {
    return json({ error: errMessage(err, "Analysis failed") }, { status: 500 });
  }
};
