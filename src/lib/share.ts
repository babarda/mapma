import type { Metadata } from "next";

import { absoluteUrl } from "./seo";

// What WhatsApp, Facebook and the others show when a page is shared: title,
// text and picture, in the language of the page. Every public page goes through
// shareMeta, scripts/check-public-text.mjs checks the exported pages.

/** Share card of a page, 1200 x 630 (scripts/share_cards.mjs). */
export const shareCard = (name: string, locale: string) => ({
  url: `/og/${name}-${locale}.jpg`,
  width: 1200,
  height: 630,
});

type Picture = { url: string; width?: number; height?: number; alt?: string };

export function shareMeta(x: {
  locale: string;
  path: string;
  title: string;
  description: string;
  type?: "website" | "article";
  image?: Picture;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const { title, description } = x;
  const images = [x.image ?? shareCard("home", x.locale)];
  return {
    openGraph: { type: x.type ?? "website", siteName: "MAPMA", url: absoluteUrl(x.locale, x.path), title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
