import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { MapPage, mapMetadata } from "@/components/artdeco/maps/MapPage";
import Years from "@/components/artdeco/maps/Years";
import { getMapWithPlaces } from "@/lib/places";

type Props = { params: { locale: string } };

export const generateMetadata = ({ params: { locale } }: Props): Promise<Metadata> => mapMetadata(locale, "years");

export default async function Page({ params: { locale } }: Props) {
  setRequestLocale(locale);
  return (
    <MapPage locale={locale} view="years">
      <Years data={await getMapWithPlaces(locale)} />
    </MapPage>
  );
}
