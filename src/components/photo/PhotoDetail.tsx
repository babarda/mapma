"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin } from "lucide-react";

import type { Photo } from "@/lib/types";
import Viewer, { type ViewerItem } from "@/components/viewer/Viewer";
import PlaceTabs from "@/components/places/PlaceTabs";
import Strip from "@/components/places/Strip";
import { inSeries, usePlaceIndex } from "@/components/places/usePlaces";
import { nameIn } from "@/lib/placeTypes";
import Comments from "./Comments";
import { categoryKey, creditOf, localePath, photoPath, storyOf } from "@/lib/seo";

interface Props {
  photo: Photo;
  all: Photo[];
  /** Ordered list to step through with the prev/next arrows (the gallery view). */
  sequence: Photo[];
  onClose: () => void;
  onShowOnMap: (photo: Photo) => void;
  onOpenPhoto: (photo: Photo) => void;
  /** Opens a photo and lets the arrows follow the list it comes from. */
  onOpenSeries: (list: Photo[], photo: Photo) => void;
  onSelectCity: (city: string) => void;
  onSelectTag: (tag: string) => void;
  onSelectPublisher: (name: string) => void;
}

// A photo opened from the map or the gallery: the full-screen viewer, with the
// story, the credits and the comments beside it.
export default function PhotoDetail(props: Props) {
  const { photo, sequence, onClose, onOpenPhoto } = props;
  const t = useTranslations("Photo");
  const locale = useLocale();

  // A photo outside the current filters is shown alone.
  const list = useMemo(
    () => (sequence.some((p) => p.id === photo.id) ? sequence : [photo]),
    [sequence, photo],
  );
  const circa = t("circa");
  const items = useMemo<ViewerItem[]>(
    () =>
      list.map((p) => ({
        key: p.id,
        src: p.imageUrl,
        thumb: p.thumbnailUrl,
        title: p.title,
        meta: [p.city, p.year != null ? `${p.yearApproximate ? `${circa} ` : ""}${p.year}` : ""]
          .filter(Boolean)
          .join(" · "),
      })),
    [list, circa],
  );

  return (
    <Viewer
      items={items}
      at={list.findIndex((p) => p.id === photo.id)}
      onStep={(i) => onOpenPhoto(list[i])}
      onClose={onClose}
      lang="fr"
      shareUrl={localePath(locale, photoPath(photo))}
      panel={<Details {...props} />}
    />
  );
}

function Details({
  photo,
  all,
  onShowOnMap,
  onOpenPhoto,
  onOpenSeries,
  onSelectCity,
  onSelectTag,
  onSelectPublisher,
}: Props) {
  const t = useTranslations("Photo");
  const tcat = useTranslations("Categories");
  const tb = useTranslations("Place");
  const locale = useLocale();

  // Comments are read once the visitor stops on a photo, not at every step.
  const [settled, setSettled] = useState(photo.id);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(photo.id), 400);
    return () => window.clearTimeout(id);
  }, [photo.id]);

  // The building or place on the photo, with its whole series by date.
  const { data: index, failed } = usePlaceIndex(true);
  const [chosen, setChosen] = useState<string | null>(null);
  const places = useMemo(
    () => (index?.of[photo.id.slice(0, 8).toLowerCase()] ?? []).map((i) => ({ i, p: index!.places[i] })),
    [index, photo.id],
  );
  const active = places.find((x) => x.p.s === chosen) ?? places[0];
  const at = active?.i;
  const series = useMemo(
    () =>
      at === undefined || !index
        ? []
        : all
            .filter((p) => index.of[p.id.slice(0, 8).toLowerCase()]?.includes(at))
            .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title, "fr") || a.id.localeCompare(b.id)),
    [all, index, at],
  );

  // Without a place: other photographs from the same city.
  const city = photo.city.trim().toLowerCase();
  const related = useMemo(
    () => all.filter((p) => p.id !== photo.id && p.city.trim().toLowerCase() === city).slice(0, 9),
    [all, photo.id, city],
  );

  const yearLabel =
    photo.year != null
      ? `${photo.yearApproximate ? `${t("circa")} ` : ""}${photo.year}`
      : t("yearUnknown");
  const link = "underline decoration-sepia-300 underline-offset-4 hover:decoration-ink";

  const yearOf = (p: Photo) => (p.year == null ? tb("undated") : `${p.yearApproximate ? `${t("circa")} ` : ""}${p.year}`);

  return (
    <div className="p-5 pb-8">
      <p className="text-sm text-sepia-600">
        {yearLabel}
        <span aria-hidden> · </span>
        <button onClick={() => onSelectCity(photo.city)} className={link}>
          {photo.city}
        </button>
      </p>
      <h2 lang="fr" dir="auto" className="mt-1 rtl:text-right font-display text-2xl leading-snug text-ink">
        {photo.title}
      </h2>
      {storyOf(photo) && (
        <p lang="fr" dir="auto" className="mt-3 text-[15px] rtl:text-right leading-relaxed text-ink/80">
          {storyOf(photo)}
        </p>
      )}

      {creditOf(photo) && (
        <p className="mt-3 text-sm italic text-ink/70">{t("source", { source: creditOf(photo) })}</p>
      )}
      <p className="mt-1 text-sm text-ink/70">
        {photo.uploaderName ? (
          <>
            {t("contributedBy")}{" "}
            <button onClick={() => onSelectPublisher(photo.uploaderName as string)} className={link}>
              {photo.uploaderName}
            </button>
          </>
        ) : (
          t("anonymous")
        )}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          onClick={() => onShowOnMap(photo)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-sepia-700 px-5 text-sm font-medium text-parchment transition hover:bg-sepia-800"
        >
          <MapPin className="h-4 w-4" /> {t("showOnMap")}
        </button>
        <a href={localePath(locale, photoPath(photo))} className={`py-2 text-sm text-ink ${link}`}>
          {t("openPage")}
        </a>
      </div>

      {active && series.length > 1 && (
        <div className="mt-6 border-t border-sepia-200 pt-4">
          <h3 className="font-display text-lg leading-snug text-ink">
            {tb("seriesOf", { name: nameIn(active.p, locale), count: series.length })}
          </h3>
          <PlaceTabs
            places={places.map(({ p }) => ({ slug: p.s, name: nameIn(p, locale), n: p.n }))}
            active={active.p.s}
            onPick={setChosen}
            label={tb("onThisPhoto")}
          />
          <div className="mt-2">
            <Strip
              small
              key={active.p.s}
              current={photo.id}
              onPick={(i) => onOpenSeries(series, series[i])}
              items={series.map((p) => ({
                id: p.id,
                th: p.thumbnailUrl,
                title: p.title,
                year: yearOf(p),
                href: inSeries(localePath(locale, photoPath(p)), active.p.s),
              }))}
            />
          </div>
          <a href={localePath(locale, `/place/${active.p.s}`)} className={`inline-block py-2 text-sm text-ink ${link}`}>
            {tb("openPlace")}
          </a>
        </div>
      )}

      {(photo.categories.length > 0 || photo.tags.length > 0) && (
        <div className="mt-5 border-t border-sepia-200 pt-4 text-sm leading-loose text-ink/80">
          {photo.categories.length > 0 && (
            <p>{photo.categories.map((c) => tcat(categoryKey(c))).join(" · ")}</p>
          )}
          {photo.tags.length > 0 && (
            <p lang="fr">
              {photo.tags.map((tag, i) => (
                <span key={`${tag}-${i}`}>
                  {i > 0 && " · "}
                  <button onClick={() => onSelectTag(tag)} className={`text-start ${link}`}>
                    {tag}
                  </button>
                </span>
              ))}
            </p>
          )}
        </div>
      )}

      {(failed || (index && !active)) && related.length > 0 && (
        <div className="mt-6">
          <h3 className="font-display text-lg text-ink">{t("moreFrom", { city: photo.city })}</h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {related.map((p) => (
              <button
                key={p.id}
                onClick={() => onOpenPhoto(p)}
                className="overflow-hidden rounded"
                title={p.title}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.thumbnailUrl}
                  alt={p.title}
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover transition-opacity hover:opacity-85"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <Comments photoId={settled} />
    </div>
  );
}
