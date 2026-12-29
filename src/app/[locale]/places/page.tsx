import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import Catalogue from "@/components/places/Catalogue";
import { Breadcrumbs, PageShell, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { getPlaces, placeRef, searchText } from "@/lib/places";
import { alternatesFor } from "@/lib/seo";
import { shareMeta } from "@/lib/share";

type Props = { params: { locale: string } };

async function texts(locale: string) {
  const { list, of } = await getPlaces();
  const t = await getTranslations({ locale, namespace: "Place" });
  return { list, t, title: t("catalogue"), intro: t("catalogueIntro", { places: list.length, count: of.size }) };
}

export async function generateMetadata({ params: { locale } }: Props): Promise<Metadata> {
  const { title, intro } = await texts(locale);
  return {
    title,
    description: intro,
    alternates: alternatesFor(locale, "/places"),
    ...shareMeta({ locale, path: "/places", title, description: intro }),
  };
}

export default async function PlacesPage({ params: { locale } }: Props) {
  setRequestLocale(locale);
  const { list, title, intro } = await texts(locale);
  const tn = await getTranslations({ locale, namespace: "Nav" });
  return (
    <>
      <SiteHeader locale={locale} active="places" />
      <PageShell>
        <Breadcrumbs locale={locale} items={[{ name: tn("home"), href: "/" }, { name: tn("places") }]} />
        <h1 className="mt-4 font-display text-3xl leading-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink/75">{intro}</p>
        <Catalogue
          items={list.map((h) => ({
            ...placeRef(h, locale),
            kind: h.kind,
            city: h.city,
            th: h.cover.thumbnailUrl,
            q: searchText(h),
          }))}
        />
      </PageShell>
      <SiteFooter locale={locale} />
    </>
  );
}
