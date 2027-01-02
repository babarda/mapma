import type { MetadataRoute } from "next";

import { getIndex } from "@/lib/archive";
import { getBuildings } from "@/lib/artDeco";
import { getPlaces } from "@/lib/places";
import { getPersonnages } from "@/lib/personnages";
import { SITE_LOCALES, absoluteUrl, photoPath } from "@/lib/seo";

// Every public page in English, French and Arabic, each entry carrying its
// hreflang alternates: home, about pages, the five hub indexes, every hub,
// every verified photograph.
export const dynamic = "force-static";

type Entry = MetadataRoute.Sitemap[number];

function entries(
  path: string,
  opts: { lastModified?: Date; changeFrequency?: Entry["changeFrequency"]; priority?: number },
): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(SITE_LOCALES.map((l) => [l, absoluteUrl(l, path)]));
  return SITE_LOCALES.map((l) => ({
    url: absoluteUrl(l, path),
    lastModified: opts.lastModified,
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
    alternates: { languages },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const idx = await getIndex();
  const out: MetadataRoute.Sitemap = [];

  out.push(...entries("/", { lastModified: now, changeFrequency: "daily", priority: 1 }));
  for (const p of ["/cities", "/places", "/decades", "/themes", "/topics", "/contributors", "/metiers", "/photographes", "/personnes", "/collections", "/rues", "/formats", "/types"]) {
    out.push(...entries(p, { lastModified: now, changeFrequency: "weekly", priority: 0.8 }));
  }
  for (const p of ["/about", "/contribute"]) {
    out.push(...entries(p, { changeFrequency: "monthly", priority: 0.5 }));
  }

  out.push(...entries("/art-deco", { changeFrequency: "weekly", priority: 0.9 }));
  for (const p of ["/art-deco/carte", "/art-deco/plan", "/art-deco/temps"]) {
    out.push(...entries(p, { changeFrequency: "monthly", priority: 0.8 }));
  }
  for (const b of getBuildings()) {
    out.push(
      ...entries(`/art-deco/${b.slug}`, { lastModified: new Date(b.updated), changeFrequency: "weekly", priority: 0.8 }),
    );
  }

  out.push(...entries("/personnages", { changeFrequency: "weekly", priority: 0.9 }));
  out.push(...entries("/cartes", { changeFrequency: "monthly", priority: 0.7 }));
  for (const p of getPersonnages()) {
    out.push(...entries(`/personnages/${p.slug}`, { lastModified: new Date(p.updated), changeFrequency: "weekly", priority: 0.8 }));
  }

  const hubSets: [string, typeof idx.cities, number][] = [
    ["/city/", idx.cities, 0.8],
    ["/decade/", idx.decades, 0.7],
    ["/theme/", idx.themes, 0.7],
    ["/topic/", idx.topics.filter((h) => !idx.topicSameAs.has(h.slug)), 0.6],
    ["/contributor/", idx.contributors, 0.5],
    ["/metier/", idx.metiers, 0.7],
    ["/photographe/", idx.photographes, 0.7],
    ["/personne/", idx.personnes, 0.7],
    ["/collection/", idx.collections, 0.7],
    ["/rue/", idx.rues, 0.7],
    ["/format/", idx.formats, 0.4],
    ["/type/", idx.types, 0.4],
  ];
  for (const [base, hubs, priority] of hubSets) {
    for (const h of hubs) {
      out.push(...entries(`${base}${h.slug}`, { lastModified: now, changeFrequency: "weekly", priority }));
    }
  }

  for (const h of (await getPlaces()).list) {
    out.push(...entries(`/place/${h.slug}`, { lastModified: now, changeFrequency: "weekly", priority: 0.8 }));
  }

  for (const photo of idx.photos) {
    const lm = photo.updatedAt ? new Date(photo.updatedAt) : undefined;
    out.push(
      ...entries(photoPath(photo), {
        lastModified: lm && !Number.isNaN(lm.getTime()) ? lm : undefined,
        changeFrequency: "monthly",
        priority: 0.6,
      }),
    );
  }
  return out;
}
