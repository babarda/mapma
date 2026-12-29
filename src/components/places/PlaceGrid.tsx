"use client";

import { useState } from "react";
import { useLocale } from "next-intl";

import type { PlacePhoto } from "@/lib/placeTypes";
import { localePath } from "@/lib/seo";
import SeriesViewer from "./SeriesViewer";
import { inSeries, useYear } from "./usePlaces";

/** A click that asks for a new tab or window stays a plain link. */
export const plainClick = (e: React.MouseEvent) =>
  !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;

/** Every photo of a place, oldest first, in the style of the page around it. */
export default function PlaceGrid({
  slug,
  photos,
  className,
  titles = true,
}: {
  slug: string;
  photos: PlacePhoto[];
  className: string;
  /** Prints the title under the year. */
  titles?: boolean;
}) {
  const locale = useLocale();
  const year = useYear();
  const [at, setAt] = useState<number | null>(null);
  return (
    <>
      <ul className={className}>
        {photos.map((p, i) => (
          <li key={p.id}>
            <a
              href={inSeries(localePath(locale, p.p), slug)}
              title={titles ? undefined : p.t}
              onClick={(e) => {
                if (!plainClick(e)) return;
                e.preventDefault();
                setAt(i);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.th} alt={p.t} loading="lazy" />
              <b>{year(p)}</b>
              {titles && (
                <span lang="fr" dir="auto">
                  {p.t}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
      <SeriesViewer slug={slug} photos={photos} at={at} setAt={setAt} />
    </>
  );
}
