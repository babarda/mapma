"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import type { PlaceFile, PlaceIndexFile, PlacePhoto } from "@/lib/placeTypes";

// The catalogue files, read once per visit and only when a page needs them.
const cache = new Map<string, Promise<unknown>>();

function read<T>(name: string): Promise<T> {
  let r = cache.get(name) as Promise<T> | undefined;
  if (!r) {
    r = fetch(`/data/places/${name}.json`).then((x) => {
      if (!x.ok) throw new Error(String(x.status));
      return x.json() as Promise<T>;
    });
    r.catch(() => cache.delete(name));
    cache.set(name, r);
  }
  return r;
}

function useFile<T>(name: string | null): { data: T | null; failed: boolean } {
  const [got, setGot] = useState<{ name: string; data: T | null } | null>(null);
  useEffect(() => {
    if (!name) return;
    let live = true;
    read<T>(name).then(
      (data) => live && setGot({ name, data }),
      () => live && setGot({ name, data: null }),
    );
    return () => {
      live = false;
    };
  }, [name]);
  const now = got && got.name === name ? got : null;
  return { data: now?.data ?? null, failed: Boolean(now && !now.data) };
}

/** The whole series of a place, oldest first. */
export const usePlace = (slug: string | null) => useFile<PlaceFile>(slug);
/** Every place of the catalogue. */
export const usePlaceIndex = (on: boolean) => useFile<PlaceIndexFile>(on ? "index" : null);

/** "1932", "c. 1932" or "undated", in the language of the page. */
export function useYear() {
  const t = useTranslations("Place");
  const tp = useTranslations("Photo");
  return (p: Pick<PlacePhoto, "y" | "a">) => (p.y == null ? t("undated") : p.a ? `${tp("circa")} ${p.y}` : String(p.y));
}

/** Link to a photo that keeps the series being looked at. */
export const inSeries = (href: string, slug: string) => `${href}#in=${slug}`;
