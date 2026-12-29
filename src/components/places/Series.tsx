"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import PhotoStage from "@/components/photo/PhotoStage";
import type { PlacePhoto, PlaceRef } from "@/lib/placeTypes";
import { localePath } from "@/lib/seo";
import PlaceTabs from "./PlaceTabs";
import Strip from "./Strip";
import { inSeries, usePlace, useYear } from "./usePlaces";

// The photo page follows one series: the photos of the building on it, or of
// its city when no place of the catalogue is named. The big photo, its arrows
// and the line of photos below all read the same series.

interface Value {
  id: string;
  places: PlaceRef[];
  active: PlaceRef | null;
  choose: (slug: string) => void;
  photos: PlacePhoto[];
  offset: number;
  total: number;
}
const Ctx = createContext<Value | null>(null);

export function SeriesProvider({
  id,
  places,
  near,
  offset,
  total,
  children,
}: {
  id: string;
  places: PlaceRef[];
  /** The photos around this one, in the series the page opens with. */
  near: PlacePhoto[];
  offset: number;
  total: number;
  children: React.ReactNode;
}) {
  const [slug, setSlug] = useState<string | null>(places[0]?.slug ?? null);
  // A link from a series says which one: #in=hotel-excelsior.
  useEffect(() => {
    const s = window.location.hash.match(/^#in=([a-z0-9-]+)$/)?.[1];
    if (s && places.some((p) => p.slug === s)) setSlug(s);
  }, [places]);
  const { data } = usePlace(slug);
  const value = useMemo<Value>(() => {
    const active = places.find((p) => p.slug === slug) ?? null;
    const base = { id, places, active, choose: setSlug };
    if (data?.photos.some((p) => p.id === id)) return { ...base, photos: data.photos, offset: 0, total: data.photos.length };
    return { ...base, photos: near, offset, total };
  }, [id, places, slug, data, near, offset, total]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const useSeries = () => useContext(Ctx)!;

/** The photo itself, with arrows to the previous and next of the series. */
export function SeriesStage({ alt }: { alt: string }) {
  const { id, photos, offset, total, active } = useSeries();
  const year = useYear();
  const items = photos.map((p) => ({
    key: p.id,
    src: p.src,
    thumb: p.th,
    title: p.t,
    meta: `${p.c} · ${year(p)}`,
    path: p.p,
  }));
  return (
    <PhotoStage
      items={items}
      at={Math.max(0, photos.findIndex((p) => p.id === id))}
      offset={offset}
      total={total}
      alt={alt}
      series={active?.slug}
    />
  );
}

/** Under the photo: every photo of the same building, oldest to newest. */
export function SeriesLine() {
  const { id, places, active, choose, photos } = useSeries();
  const t = useTranslations("Place");
  const locale = useLocale();
  const year = useYear();
  if (!active) return null;
  return (
    <section className="mt-8 border-t border-sepia-200 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-display text-2xl text-ink">
          {t("seriesOf", { name: active.name, count: active.n })}
        </h2>
        <Link href={`/place/${active.slug}`} className="py-1 text-sm text-sepia-700 underline underline-offset-4 hover:text-ink">
          {t("openPlace")}
        </Link>
      </div>
      <PlaceTabs places={places} active={active.slug} onPick={choose} label={t("onThisPhoto")} />
      <div className="mt-3">
        <Strip
          key={active.slug}
          current={id}
          items={photos.map((p) => ({
            id: p.id,
            th: p.th,
            title: p.t,
            year: year(p),
            href: inSeries(localePath(locale, p.p), active.slug),
          }))}
        />
      </div>
    </section>
  );
}
