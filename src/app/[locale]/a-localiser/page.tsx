import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { Breadcrumbs, PageShell, PhotoGrid, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { getArchive } from "@/lib/archive";
import { isPending } from "@/lib/pending";
import { alternatesFor } from "@/lib/seo";

// Photos whose city is known but not the exact spot. Badr Abardazzou, 2026-12-31.
type Props = { params: { locale: string } };

const TX: Record<string, { title: string; intro: string; map: string; photos: (n: number) => string }> = {
  fr: {
    title: "Lieux à retrouver",
    intro:
      "Ces photographies et cartes postales sont datées et rattachées à leur ville, mais leur emplacement exact reste inconnu. Elles n'apparaissent pas encore sur la carte. Si vous reconnaissez une rue, un bâtiment ou un point de vue, dites-le dans les commentaires de la photo.",
    map: "Carte",
    photos: (n) => `${n} photo${n > 1 ? "s" : ""}`,
  },
  en: {
    title: "Place to be found",
    intro:
      "These photographs and postcards are dated and tied to their city, but their exact spot is still unknown. They are not on the map yet. If you recognise a street, a building or a viewpoint, say so in the photo's comments.",
    map: "Map",
    photos: (n) => `${n} photo${n > 1 ? "s" : ""}`,
  },
  ar: {
    title: "مكان يجب تحديده",
    intro:
      "هذه الصور والبطاقات البريدية مؤرخة ومرتبطة بمدينتها، لكن مكانها الدقيق ما زال مجهولا. لم تظهر بعد على الخريطة. إذا تعرفت على شارع أو بناية أو زاوية نظر، اكتب ذلك في تعليقات الصورة.",
    map: "الخريطة",
    photos: (n) => `${n} صورة`,
  },
};

const tx = (locale: string) => TX[locale] ?? TX.fr;

export async function generateMetadata({ params: { locale } }: Props): Promise<Metadata> {
  const t = tx(locale);
  return { title: t.title, description: t.intro.slice(0, 155), alternates: alternatesFor(locale, "/a-localiser") };
}

export default async function PendingPage({ params: { locale } }: Props) {
  setRequestLocale(locale);
  const t = tx(locale);
  const pending = (await getArchive()).filter(isPending);
  const byCity = new Map<string, typeof pending>();
  for (const p of pending) {
    const c = p.city || "?";
    byCity.set(c, [...(byCity.get(c) ?? []), p]);
  }
  const cities = [...byCity.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "fr"));
  return (
    <>
      <SiteHeader locale={locale} />
      <PageShell>
        <Breadcrumbs locale={locale} items={[{ name: t.map, href: "/" }, { name: t.title }]} />
        <h1 className="mt-4 font-display text-3xl text-ink">{t.title}</h1>
        <p className="mt-3 max-w-3xl text-sepia-700" dir="auto">
          {t.intro}
        </p>
        {cities.map(([city, photos]) => (
          <section key={city} className="mt-10">
            <h2 className="font-display text-xl text-ink">
              {city} <span className="text-sm text-sepia-600">{t.photos(photos.length)}</span>
            </h2>
            <div className="mt-3">
              <PhotoGrid photos={[...photos].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))} />
            </div>
          </section>
        ))}
      </PageShell>
      <SiteFooter locale={locale} />
    </>
  );
}
