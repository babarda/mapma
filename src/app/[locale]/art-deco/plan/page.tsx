import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { MapPage, mapMetadata } from "@/components/artdeco/maps/MapPage";
import Plan from "@/components/artdeco/maps/Plan";
import { getMapWithPlaces } from "@/lib/places";

type Props = { params: { locale: string } };

export const generateMetadata = ({ params: { locale } }: Props): Promise<Metadata> => mapMetadata(locale, "plan");

export default async function Page({ params: { locale } }: Props) {
  setRequestLocale(locale);
  return (
    <MapPage locale={locale} view="plan">
      <Plan data={await getMapWithPlaces(locale)} />
    </MapPage>
  );
}
