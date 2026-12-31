import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import Wall, { type WallCard } from "@/components/personnages/Wall";
import "@/components/personnages/personnages.css";
import { Breadcrumbs, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CATEGORIES, ERAS, coverOf, getPersonnages, personnageImg } from "@/lib/personnages";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";

// Personnages: the portrait wall. Author: Badr Abardazzou, 2026-12-30.

type Props = { params: { locale: string } };

export async function generateMetadata({ params: { locale } }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "Personnages" });
  const firstCover = getPersonnages().map(coverOf).find(Boolean);
  const images = firstCover ? [`${SITE_URL}${personnageImg(firstCover.img)}`] : [];
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    alternates: alternatesFor(locale, "/personnages"),
    openGraph: { type: "website", siteName: "MAPMA", url: absoluteUrl(locale, "/personnages"), title: t("metaTitle"), description: t("metaDescription"), images },
    twitter: { card: "summary_large_image", title: t("metaTitle"), description: t("metaDescription"), images },
  };
}

export default async function PersonnagesPage({ params: { locale } }: Props) {
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Personnages" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const people = getPersonnages();
  const cards: WallCard[] = people.map((p) => {
    const c = coverOf(p);
    return {
    slug: p.slug,
    name: p.name,
    nameAr: p.nameAr,
    category: p.category,
    span: p.span,
    era: p.era,
    img: c ? personnageImg(c.img) : undefined,
    w: c?.w,
    h: c?.h,
    pos: p.coverPos,
    kinds: Array.from(new Set(p.photos.map((x) => (x.kind === "engraving" ? "painting" : x.kind)))),
    n: p.photos.length,
    };
  });
  const labels = {
    all: t("all"),
    category: t("category"),
    era: t("era"),
    image: t("image"),
    search: t("search"),
    photos: t.raw("photos") as string,
    photo1: t("photo1"),
    none: t("none"),
    cats: Object.fromEntries(CATEGORIES.map((c) => [c, t(`cat_${c}`)])),
    eras: ERAS.map((e) => ({ ...e, label: t(`era_${e.key}`) })),
    kinds: { photo: t("kind_photo"), painting: t("kind_painting"), postcard: t("kind_postcard") },
  };
  return (
    <div className="pn">
      <SiteHeader locale={locale} active="personnages" />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Breadcrumbs locale={locale} items={[{ name: tn("map"), href: "/" }, { name: tn("personnages") }]} />
        <h1 className="mt-4">{t("title")}</h1>
        <p className="pn-intro">{t("intro")}</p>
        <Wall cards={cards} labels={labels} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
