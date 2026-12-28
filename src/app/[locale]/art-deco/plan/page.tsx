import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { MapPage, mapMetadata } from "@/components/artdeco/maps/MapPage";
import Plan from "@/components/artdeco/maps/Plan";
import { getMap } from "@/lib/artDeco";

type Props = { params: { locale: string } };

export const generateMetadata = ({ params: { locale } }: Props): Promise<Metadata> => mapMetadata(locale, "plan");

export default function Page({ params: { locale } }: Props) {
  setRequestLocale(locale);
  return (
    <MapPage locale={locale} view="plan">
      <Plan data={getMap(locale)} />
    </MapPage>
  );
}
