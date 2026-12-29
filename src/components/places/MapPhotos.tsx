"use client";

import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import type { PlaceRef } from "@/lib/placeTypes";
import PlaceGrid from "./PlaceGrid";
import { usePlace } from "./usePlaces";

/** Side panel of the art deco maps: all our photos of the chosen building. */
export default function MapPhotos({ place }: { place: PlaceRef }) {
  const t = useTranslations("Place");
  const { data, failed } = usePlace(place.slug);
  return (
    <section className="am-ours">
      <h3>{place.from === place.to ? t("ourPhotosOne", { count: place.n, year: place.from ?? "" }) : t("ourPhotos", { count: place.n, from: place.from ?? "", to: place.to ?? "" })}</h3>
      {data ? (
        <PlaceGrid slug={place.slug} photos={data.photos} className="am-grid" titles={false} />
      ) : (
        !failed && (
          <ul className="am-grid" aria-hidden>
            {Array.from({ length: Math.min(place.n, 12) }, (_, i) => (
              <li key={i} className="wait" />
            ))}
          </ul>
        )
      )}
      <Link href={`/place/${place.slug}`} className="am-all">
        {t("openPlace")}
      </Link>
    </section>
  );
}
