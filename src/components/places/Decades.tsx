"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { PlacePhoto } from "@/lib/placeTypes";
import { localePath } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { plainClick } from "./PlaceGrid";
import SeriesViewer from "./SeriesViewer";
import { inSeries, useYear } from "./usePlaces";

/** The page of a place: a bar of decades that stays on screen, then every photo by date. */
export default function Decades({ slug, photos, cover }: { slug: string; photos: PlacePhoto[]; cover: string }) {
  const t = useTranslations("Place");
  const th = useTranslations("Hub");
  const locale = useLocale();
  const year = useYear();
  const [at, setAt] = useState<number | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);

  const groups = useMemo(() => {
    const m = new Map<string, { p: PlacePhoto; i: number }[]>();
    photos.forEach((p, i) => {
      const k = p.y == null ? "none" : String(Math.floor(p.y / 10) * 10);
      const g = m.get(k);
      if (g) g.push({ p, i });
      else m.set(k, [{ p, i }]);
    });
    return [...m];
  }, [photos]);
  const most = Math.max(...groups.map(([, g]) => g.length));
  const label = (k: string) => (k === "none" ? t("undatedPlural") : th("decadeLabel", { decade: Number(k) }));

  // The decade being read is marked in the bar.
  useEffect(() => {
    const read = () => {
      const top = (bar.current?.offsetHeight ?? 0) + 40;
      let k: string | null = null;
      for (const [g] of groups) {
        const el = document.getElementById(`d${g}`);
        if (el && el.getBoundingClientRect().top <= top) k = g;
      }
      setSeen(k);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [groups]);
  useEffect(() => {
    const on = bar.current?.querySelector<HTMLElement>("[aria-current]");
    const box = on?.closest("ul");
    if (on && box) box.scrollLeft += on.getBoundingClientRect().left - box.getBoundingClientRect().left - box.clientWidth / 2;
  }, [seen]);

  return (
    <>
      {groups.length > 1 && (
        <nav ref={bar} aria-label={th("byDecade")} className="sticky top-0 z-20 -mx-4 mt-8 border-b border-sepia-200 bg-parchment px-4 pt-2 sm:-mx-6 sm:px-6">
          <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {groups.map(([k, g]) => (
              <li key={k} className="min-w-[4.75rem] flex-1">
                <a
                  href={`#d${k}`}
                  aria-current={seen === k ? "true" : undefined}
                  aria-label={`${label(k)}, ${t("count", { count: g.length })}`}
                  onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    document.getElementById(`d${k}`)?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={cn(
                    "group flex flex-col items-center border-b-2 pb-2 text-sm",
                    seen === k ? "border-ink font-semibold text-ink" : "border-transparent text-sepia-700 hover:text-ink",
                  )}
                >
                  <span className="text-xs font-normal tabular-nums text-sepia-600">{g.length}</span>
                  <span className="flex h-7 w-full items-end px-2" aria-hidden>
                    <span
                      className={cn("w-full", seen === k ? "bg-ink" : "bg-sepia-300 group-hover:bg-sepia-500")}
                      style={{ height: `${Math.max(8, Math.round((g.length / most) * 100))}%` }}
                    />
                  </span>
                  <span className="mt-1 whitespace-nowrap tabular-nums">{k === "none" ? t("undated") : k}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {groups.map(([k, g], n) => (
        <section key={k} id={`d${k}`} className="scroll-mt-24 pt-8">
          <h2 className="flex items-baseline gap-3 font-display text-2xl text-ink">
            <span className="first-letter:uppercase">{label(k)}</span>
            <span className="font-body text-sm tabular-nums text-sepia-600">{t("count", { count: g.length })}</span>
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4">
            {g.map(({ p, i }) => (
              <li key={p.id}>
                <a
                  href={inSeries(localePath(locale, p.p), slug)}
                  onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    setAt(i);
                  }}
                  className="group block"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.th}
                    alt={p.t}
                    loading={n === 0 && p.id !== cover ? "eager" : "lazy"}
                    className="aspect-[4/3] w-full rounded bg-sepia-100 object-cover transition-opacity group-hover:opacity-90"
                  />
                  <span className="mt-2 block text-base font-semibold tabular-nums leading-none text-ink">{year(p)}</span>
                  <span lang="fr" dir="auto" className="mt-1 line-clamp-2 text-sm leading-snug text-ink/80 group-hover:underline">
                    {p.t}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <SeriesViewer slug={slug} photos={photos} at={at} setAt={setAt} />
    </>
  );
}
