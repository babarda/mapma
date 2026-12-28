import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { MapPage, mapMetadata } from "@/components/artdeco/maps/MapPage";
import Years from "@/components/artdeco/maps/Years";
import { getMap } from "@/lib/artDeco";

type Props = { params: { locale: string } };

export const generateMetadata = ({ params: { locale } }: Props): Promise<Metadata> => mapMetadata(locale, "years");

export default function Page({ params: { locale } }: Props) {
  setRequestLocale(locale);
  return (
    <MapPage locale={locale} view="years">
      <Years data={getMap(locale)} />
    </MapPage>
  );
}
