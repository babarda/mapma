"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";

import { useBackToClose } from "@/components/viewer/useBackToClose";
import { nameIn, type PlacePhoto } from "@/lib/placeTypes";
import { localePath } from "@/lib/seo";
import { inSeries, usePlace, useYear } from "./usePlaces";

const Viewer = dynamic(() => import("@/components/viewer/Viewer"), { ssr: false });

interface Props {
  slug: string;
  photos: PlacePhoto[];
  /** Position of the photo on screen, null when closed. */
  at: number | null;
  setAt: (at: number | null) => void;
}

/** Full-screen view of a whole series, oldest to newest, with the text of each photo. */
export default function SeriesViewer({ slug, photos, at, setAt }: Props) {
  const locale = useLocale();
  const year = useYear();
  const close = useBackToClose(at !== null, () => setAt(null));
  const items = useMemo(
    () => photos.map((p) => ({ key: p.id, src: p.src, thumb: p.th, title: p.t, meta: `${p.c} · ${year(p)}` })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [photos, locale],
  );
  if (at === null || !photos[at]) return null;
  return (
    <Viewer
      items={items}
      at={at}
      onStep={setAt}
      onClose={close}
      lang="fr"
      shareUrl={localePath(locale, photos[at].p)}
      panel={<Text slug={slug} photo={photos[at]} />}
    />
  );
}

function Text({ slug, photo }: { slug: string; photo: PlacePhoto }) {
  const t = useTranslations("Place");
  const tp = useTranslations("Photo");
  const locale = useLocale();
  const year = useYear();
  // Texts come with the file of the place; the page itself only holds the pictures.
  const { data } = usePlace(slug);
  const p = data?.photos.find((x) => x.id === photo.id) ?? photo;
  const link = "underline decoration-sepia-300 underline-offset-4 hover:decoration-ink";
  return (
    <div className="p-5 pb-8">
      <p className="text-sm text-sepia-600">
        {year(p)}
        <span aria-hidden> · </span>
        {p.c}
      </p>
      <h2 lang="fr" dir="auto" className="mt-1 font-display text-2xl leading-snug text-ink rtl:text-right">
        {p.t}
      </h2>
      {p.d && (
        <p lang="fr" dir="auto" className="mt-3 text-[15px] leading-relaxed text-ink/80 rtl:text-right">
          {p.d}
        </p>
      )}
      {p.so && <p className="mt-3 text-sm italic text-ink/70">{tp("source", { source: p.so })}</p>}
      <p className="mt-4 text-sm">
        <a href={inSeries(localePath(locale, p.p), slug)} className={`inline-block py-2 text-ink ${link}`}>
          {tp("openPage")}
        </a>
      </p>
      {data && p.o && p.o.length > 0 && (
        <div className="mt-4 border-t border-sepia-200 pt-4 text-sm">
          <h3 className="font-display text-lg text-ink">{t("alsoHere")}</h3>
          <ul className="mt-2">
            {p.o.map((s) => {
              const o = data.others[s];
              return (
                o && (
                  <li key={s} className="flex items-baseline justify-between gap-3 border-b border-sepia-100">
                    <a href={localePath(locale, `/place/${s}`)} className="py-2 text-ink underline-offset-4 hover:underline">
                      {nameIn(o, locale)}
                    </a>
                    <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-sepia-600">{t("count", { count: o.n })}</span>
                  </li>
                )
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
