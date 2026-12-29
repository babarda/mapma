"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { plainClick } from "./PlaceGrid";

export interface StripItem {
  id: string;
  th: string;
  title: string;
  year: string;
  href: string;
}

/** The series on one line, oldest first, resting on the photo being looked at. */
export default function Strip({
  items,
  current,
  onPick,
  small = false,
}: {
  items: StripItem[];
  current?: string;
  /** Opens the photo without leaving the page. */
  onPick?: (index: number) => void;
  small?: boolean;
}) {
  const t = useTranslations("Place");
  const box = useRef<HTMLUListElement>(null);
  const n = items.length;

  // Scrolls the line only, never the page.
  useEffect(() => {
    const el = box.current;
    const on = el?.querySelector<HTMLElement>("[aria-current]");
    if (!el || !on) return;
    const a = el.getBoundingClientRect();
    const b = on.getBoundingClientRect();
    el.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [current, n]);

  // left and right are those of the screen, whatever the reading direction
  const slide = (d: number) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.85, behavior: "smooth" });
  const arrow =
    "absolute top-0 hidden h-[calc(100%-2.75rem)] w-9 items-center justify-center bg-parchment/90 text-ink transition hover:bg-white sm:flex";

  return (
    <div className="relative">
      <ul ref={box} className="flex gap-2 overflow-x-auto pb-3 [scrollbar-color:#bfa98a_transparent] [scrollbar-width:thin]">
        {items.map((p, i) => {
          const on = p.id === current;
          return (
            <li key={p.id} className={cn("shrink-0", small ? "w-24" : "w-32 sm:w-36")}>
              <a
                href={p.href}
                title={p.title}
                aria-current={on ? "true" : undefined}
                onClick={(e) => {
                  if (!plainClick(e)) return;
                  if (on) e.preventDefault();
                  else if (onPick) {
                    e.preventDefault();
                    onPick(i);
                  }
                }}
                className="group block"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.th}
                  alt={p.title}
                  loading="lazy"
                  className={cn(
                    "aspect-[4/3] w-full rounded object-cover",
                    on ? "outline outline-[3px] -outline-offset-[3px] outline-ink" : "opacity-90 transition-opacity group-hover:opacity-100",
                  )}
                />
                <span
                  className={cn(
                    "mt-1 block text-center text-sm tabular-nums",
                    on ? "font-semibold text-ink" : "text-sepia-700 group-hover:text-ink group-hover:underline",
                  )}
                >
                  {p.year}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {!small && n > 7 && (
        <>
          <button type="button" onClick={() => slide(-1)} aria-label={t("slideLeft")} className={`${arrow} left-0`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button type="button" onClick={() => slide(1)} aria-label={t("slideRight")} className={`${arrow} right-0`}>
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      )}
    </div>
  );
}
