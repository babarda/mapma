"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";

import { useBackToClose } from "@/components/viewer/useBackToClose";
import { localePath } from "@/lib/seo";

const Viewer = dynamic(() => import("@/components/viewer/Viewer"), { ssr: false });

export interface StageItem {
  key: string;
  src: string;
  thumb: string;
  title: string;
  meta: string;
  /** Path of the photo's own page, without the language. */
  path: string;
}

interface Props {
  /** The photo and its neighbours by date, in the series of its building or city. */
  items: StageItem[];
  at: number;
  /** Position of items[0] in the whole series, and length of that series. */
  offset: number;
  total: number;
  alt: string;
  /** Place whose photos these are: the next page follows the same series. */
  series?: string;
}

const OPEN = "#photo";
const arrow =
  "absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-parchment text-ink shadow-[0_1px_8px_rgba(0,0,0,.45)] transition hover:bg-white";

// The photo of a photo page: click to open it full screen, arrows to the
// previous and next photo of the series.
export default function PhotoStage({ items, at, offset, total, alt, series }: Props) {
  const t = useTranslations("Viewer");
  const locale = useLocale();
  const [seen, setSeen] = useState<number | null>(null);
  const href = (i: number) => localePath(locale, items[i].path);
  const go = (i: number) => (series ? `${href(i)}#in=${series}` : href(i));

  // Closing after a few steps leads to the page of the photo on screen.
  const moved = (i: number | null) => i !== null && i !== at;
  const close = useBackToClose(seen !== null, () => setSeen(null));
  function onClose() {
    if (moved(seen)) window.location.replace(go(seen as number));
    else close();
  }

  // Only the neighbours are in this page. At the last of them, the viewer goes
  // on in the page of that photo, which knows the following ones.
  function onStep(i: number) {
    const edge = (i === 0 && offset > 0) || (i === items.length - 1 && offset + items.length < total);
    if (edge) window.location.replace(href(i) + OPEN);
    else setSeen(i);
  }

  useEffect(() => {
    if (window.location.hash !== OPEN) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    setSeen(at);
  }, [at]);

  useEffect(() => {
    if (seen !== null) return;
    const rtl = document.documentElement.dir === "rtl";
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const i = at + (rtl ? -d : d);
      if (d && items[i]) window.location.assign(`${localePath(locale, items[i].path)}${series ? `#in=${series}` : ""}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seen, at, items, locale, series]);

  const photo = items[at];
  return (
    <div className="relative bg-[#14100c]">
      <button
        type="button"
        onClick={() => setSeen(at)}
        aria-label={t("enlarge")}
        className="block w-full cursor-zoom-in"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.src}
          alt={alt}
          className="max-h-[75vh] min-h-[220px] w-full object-contain"
          fetchPriority="high"
        />
        <span className="absolute bottom-3 end-3 flex items-center gap-2 rounded-full bg-parchment px-4 py-2 text-sm font-medium text-ink shadow-[0_1px_8px_rgba(0,0,0,.45)]">
          <Maximize2 className="h-4 w-4" /> {t("zoomIn")}
        </span>
      </button>
      {items[at - 1] && (
        <a href={go(at - 1)} rel="prev" aria-label={t("prev")} className={`${arrow} start-3`}>
          <ChevronLeft className="h-7 w-7 rtl:rotate-180" strokeWidth={2.5} />
        </a>
      )}
      {items[at + 1] && (
        <a href={go(at + 1)} rel="next" aria-label={t("next")} className={`${arrow} end-3`}>
          <ChevronRight className="h-7 w-7 rtl:rotate-180" strokeWidth={2.5} />
        </a>
      )}
      {seen !== null && (
        <Viewer
          items={items}
          at={seen}
          offset={offset}
          total={total}
          lang="fr"
          shareUrl={href(seen)}
          onStep={onStep}
          onClose={onClose}
        />
      )}
    </div>
  );
}
