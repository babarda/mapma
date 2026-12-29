"use client";

import type { PlaceRef } from "@/lib/placeTypes";
import { cn } from "@/lib/utils";

/** The places of one photo: choose whose series to follow. */
export default function PlaceTabs({
  places,
  active,
  onPick,
  label,
}: {
  places: Pick<PlaceRef, "slug" | "name" | "n">[];
  active: string;
  onPick: (slug: string) => void;
  label: string;
}) {
  if (places.length < 2) return null;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-5 text-sm">
      {places.map((p) => (
        <button
          key={p.slug}
          type="button"
          aria-pressed={p.slug === active}
          onClick={() => onPick(p.slug)}
          className={cn(
            "min-h-[40px] text-start underline-offset-[6px]",
            p.slug === active
              ? "font-semibold text-ink underline decoration-2"
              : "text-sepia-700 hover:text-ink hover:underline",
          )}
        >
          {p.name} <span className="font-normal tabular-nums text-sepia-600">{p.n}</span>
        </button>
      ))}
    </div>
  );
}
