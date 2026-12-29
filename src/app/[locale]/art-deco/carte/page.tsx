import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { MapPage, mapMetadata } from "@/components/artdeco/maps/MapPage";
import Volumes from "@/components/artdeco/maps/Volumes";
import { getMapWithPlaces } from "@/lib/places";

type Props = { params: { locale: string } };

export const generateMetadata = ({ params: { locale } }: Props): Promise<Metadata> => mapMetadata(locale, "volumes");

export default async function Page({ params: { locale } }: Props) {
  setRequestLocale(locale);
  return (
    <MapPage locale={locale} view="volumes">
      <Volumes data={await getMapWithPlaces(locale)} />
    </MapPage>
  );
}
