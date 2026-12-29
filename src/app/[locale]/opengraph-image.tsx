import { readFile } from "node:fs/promises";
import path from "node:path";

// Address of the share card used by links shared before 29 Dec 2026. Pages now
// name their own card (lib/share.ts); this route returns the same picture.
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "fr" }, { locale: "ar" }];
}

export default async function Image({ params }: { params: { locale: string } }) {
  const jpg = await readFile(path.join(process.cwd(), `public/og/home-${params.locale}.jpg`));
  return new Response(new Uint8Array(jpg), { headers: { "content-type": "image/jpeg" } });
}
