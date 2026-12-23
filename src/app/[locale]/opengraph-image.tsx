import { readFile } from "node:fs/promises";
import path from "node:path";

// Social share card, 1200 x 630. The static export writes it once per locale
// from src/app/_og/card.png (rendered from src/app/_og/card.html, same sepia
// frame and words as the former ImageResponse card, which cannot run in a
// static export on this build machine).
export const alt = "MAPMA, Morocco's Photographic Memory";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "fr" }, { locale: "ar" }];
}

export default async function Image() {
  const png = await readFile(path.join(process.cwd(), "src/app/_og/card.png"));
  return new Response(png, { headers: { "content-type": "image/png" } });
}
