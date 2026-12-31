// Shared facets of a photo (rule 31 Dec 2026, everything interlinked): trade,
// photographer or publisher, named person, collection or series, format and kind. The values sit in
// columns of the photos table, filled by scripts/facets/fill.mjs from
// content/facets/vocab.json. Author: Badr Abardazzou, 2026-12-31.

import vocab from "../../content/facets/vocab.json";
import type { Photo } from "./types";
import { slugify } from "./seo";

export type FacetKind = "metier" | "photographe" | "personne" | "collection" | "rue" | "format" | "type";
export const FACET_KINDS: FacetKind[] = ["metier", "photographe", "personne", "collection", "rue", "format", "type"];

interface TradeDef { slug: string; fr: string; en: string; ar: string; personnage?: string }
interface PersonDef { slug: string; name: string; personnage?: string }

const TRADES = new Map<string, TradeDef>((vocab.trades as TradeDef[]).map((t) => [t.slug, t]));
const PEOPLE = new Map<string, PersonDef>((vocab.people as PersonDef[]).map((p) => [p.slug, p]));

export function tradeLabel(slug: string, locale: string): string {
  const t = TRADES.get(slug);
  if (!t) return slug;
  return locale === "ar" ? t.ar : locale === "en" ? t.en : t.fr;
}

export function personLabel(slug: string): string {
  return PEOPLE.get(slug)?.name ?? slug;
}

/** Personnages page of a trade or a person, when the archive has one. */
export function personnageOf(kind: "metier" | "personne", slug: string): string | null {
  const d = kind === "metier" ? TRADES.get(slug) : PEOPLE.get(slug);
  return d?.personnage ?? null;
}

/** Photographer then publisher, as printed, with the slug of their page. */
export function creditsOf(p: Photo): { name: string; slug: string; role: "photographer" | "publisher" }[] {
  const out: { name: string; slug: string; role: "photographer" | "publisher" }[] = [];
  if (p.photographer) out.push({ name: p.photographer, slug: slugify(p.photographer), role: "photographer" });
  if (p.publisher) out.push({ name: p.publisher, slug: slugify(p.publisher), role: "publisher" });
  return out;
}

/** Page slug of a street: the name and its city, since every city has a Boulevard Mohammed V. */
export function streetSlug(p: Photo): string {
  return `${slugify(p.street ?? "")}-${slugify(p.city ?? "")}`;
}

/** The facet values of one photo, as {slug, name}; names of trades are French here. */
export function facetKeys(p: Photo, kind: FacetKind): { slug: string; name: string }[] {
  switch (kind) {
    case "metier":
      return (p.trades ?? []).filter((s) => TRADES.has(s)).map((s) => ({ slug: s, name: tradeLabel(s, "fr") }));
    case "photographe":
      return creditsOf(p).map((c) => ({ slug: c.slug, name: c.name }));
    case "personne":
      return (p.people ?? []).filter((s) => PEOPLE.has(s)).map((s) => ({ slug: s, name: personLabel(s) }));
    case "collection":
      return p.collection ? [{ slug: slugify(p.collection), name: p.collection }] : [];
    case "rue":
      return p.street ? [{ slug: streetSlug(p), name: p.street }] : [];
    case "format":
      return p.orientation ? [{ slug: p.orientation, name: p.orientation }] : [];
    case "type":
      return p.kind ? [{ slug: p.kind, name: p.kind }] : [];
  }
}
