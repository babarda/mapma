"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin } from "lucide-react";

import type { Photo } from "@/lib/types";
import Viewer, { type ViewerItem } from "@/components/viewer/Viewer";
import Comments from "./Comments";
import { categoryKey, localePath, photoPath } from "@/lib/seo";

interface Props {
  photo: Photo;
  all: Photo[];
  /** Ordered list to step through with the prev/next arrows (the gallery view). */
  sequence: Photo[];
  onClose: () => void;
  onShowOnMap: (photo: Photo) => void;
  onOpenPhoto: (photo: Photo) => void;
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
  onSelectCity,
  onSelectTag,
  onSelectPublisher,
}: Props) {
  const t = useTranslations("Photo");
  const tcat = useTranslations("Categories");
  const locale = useLocale();

  // Comments are read once the visitor stops on a photo, not at every step.
  const [settled, setSettled] = useState(photo.id);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(photo.id), 400);
    return () => window.clearTimeout(id);
  }, [photo.id]);

  // Other photographs from the same city/area.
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
      {photo.description && (
        <p lang="fr" dir="auto" className="mt-3 text-[15px] rtl:text-right leading-relaxed text-ink/80">
          {photo.description}
        </p>
      )}

      {photo.source && (
        <p className="mt-3 text-sm italic text-ink/70">{t("source", { source: photo.source })}</p>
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

      {related.length > 0 && (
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
