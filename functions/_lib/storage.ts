import type { Env } from "./env";

// Port of src/lib/storage.ts on the R2 binding (bucket mapma-images).
// Keys and public URLs are the same as the Vercel build wrote.

export async function putImage(
  env: Env,
  key: string,
  body: ArrayBuffer | Uint8Array | string,
  contentType: string,
): Promise<string> {
  if (!env.IMAGES || !env.R2_PUBLIC_URL) throw new Error("Storage not configured");
  await env.IMAGES.put(key, body, { httpMetadata: { contentType } });
  return `${env.R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
}

export function keyFromUrl(urlOrPath: string): string | null {
  try {
    const pathname = urlOrPath.startsWith("http") ? new URL(urlOrPath).pathname : urlOrPath;
    const cleaned = pathname.replace(/^\/+/, "").replace(/^uploads\//, "");
    return cleaned || null;
  } catch {
    return null;
  }
}

/** Best effort: a missing object is not an error. */
export async function deleteImage(env: Env, key: string): Promise<void> {
  if (!env.IMAGES) return;
  await env.IMAGES.delete(key);
}
