import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { Breadcrumbs, PageShell, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { alternatesFor } from "@/lib/seo";

// Old city plans of Morocco, by city and by date, each with its source. Badr Abardazzou, 2027-01-02.
// Content: content/cartes.json, built by photo_pipeline/mapma_batch/research/street_names/build_cartes.py.

type Props = { params: { locale: string } };
type Carte = {
  slug: string; city: string; date: string; contentDate: string; title: string; source: string; url: string;
  dictionary: boolean; img?: string; thumb?: string; w?: number; h?: number;
};

const TX: Record<string, {
  title: string; intro: string; map: string; source: string; undated: string; survey: (y: string) => string;
  streets: string; streetsLink: string; posted: string; maps: (n: number) => string; open: string;
}> = {
  fr: {
    title: "Cartes anciennes",
    intro:
      "Plans des villes du Maroc, de la fin du XIXe siècle aux années 1970, classés par ville et par date. Chaque plan renvoie à la bibliothèque ou à la publication d'où il vient. Les plans de 1942 donnent les noms des rues de l'époque, rue par rue : c'est grâce à eux que des cartes postales retrouvent le nom actuel de leur rue.",
    map: "Carte",
    source: "Source",
    undated: "sans date",
    survey: (y) => `levé de ${y}`,
    streets: "Les noms de rues de ce plan servent à retrouver les rues d'aujourd'hui.",
    streetsLink: "Voir les rues",
    posted: "Plans publiés dans les groupes",
    maps: (n) => `${n} plan${n > 1 ? "s" : ""}`,
    open: "Ouvrir en grand",
  },
  en: {
    title: "Old maps",
    intro:
      "City plans of Morocco, from the late 19th century to the 1970s, by city and by date. Each plan links to the library or the post it comes from. The 1942 plans give the street names of the time, street by street: they help postcards find the present name of their street.",
    map: "Map",
    source: "Source",
    undated: "undated",
    survey: (y) => `surveyed ${y}`,
    streets: "The street names on this plan help find today's streets.",
    streetsLink: "See the streets",
    posted: "Plans posted in the groups",
    maps: (n) => `${n} plan${n > 1 ? "s" : ""}`,
    open: "Open full size",
  },
  ar: {
    title: "خرائط قديمة",
    intro:
      "تصاميم مدن المغرب، من أواخر القرن التاسع عشر إلى سبعينيات القرن العشرين، مرتبة حسب المدينة والتاريخ. كل تصميم يحيل إلى المكتبة أو المنشور الذي جاء منه. تصاميم 1942 تعطي أسماء الشوارع في ذلك الوقت، شارعا شارعا، وبفضلها تجد بعض البطاقات البريدية الاسم الحالي لشارعها.",
    map: "الخريطة",
    source: "المصدر",
    undated: "بدون تاريخ",
    survey: (y) => `مسح ${y}`,
    streets: "أسماء الشوارع في هذا التصميم تساعد على إيجاد شوارع اليوم.",
    streetsLink: "الشوارع",
    posted: "تصاميم منشورة في المجموعات",
    maps: (n) => `${n} تصميم`,
    open: "فتح بالحجم الكامل",
  },
};

const tx = (locale: string) => TX[locale] ?? TX.fr;

function getCartes(): Carte[] {
  const f = path.join(process.cwd(), "content", "cartes.json");
  return (JSON.parse(fs.readFileSync(f, "utf8")) as { maps: Carte[] }).maps;
}

export async function generateMetadata({ params: { locale } }: Props): Promise<Metadata> {
  const t = tx(locale);
  return { title: t.title, description: t.intro.slice(0, 155), alternates: alternatesFor(locale, "/cartes") };
}

function dateText(c: Carte, t: ReturnType<typeof tx>) {
  if (!c.date) return t.undated;
  return c.contentDate ? `${c.date} (${t.survey(c.contentDate)})` : c.date;
}

export default async function CartesPage({ params: { locale } }: Props) {
  setRequestLocale(locale);
  const t = tx(locale);
  const cartes = getCartes();
  const byCity = new Map<string, Carte[]>();
  for (const c of cartes) byCity.set(c.city, [...(byCity.get(c.city) ?? []), c]);
  const order = (c: Carte) => (c.date ? Number(c.date) : 9999);
  const cities = [...byCity.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "fr"));
  return (
    <>
      <SiteHeader locale={locale} active="cartes" />
      <PageShell>
        <Breadcrumbs locale={locale} items={[{ name: t.map, href: "/" }, { name: t.title }]} />
        <h1 className="mt-4 font-display text-3xl text-ink">{t.title}</h1>
        <p className="mt-3 max-w-3xl text-sepia-700" dir="auto">
          {t.intro}
        </p>
        {cities.map(([city, list]) => {
          const sorted = [...list].sort((a, b) => order(a) - order(b));
          const withImg = sorted.filter((c) => c.img);
          const posted = sorted.filter((c) => !c.img);
          return (
            <section key={city} className="mt-12">
              <h2 className="font-display text-2xl text-ink">
                {city} <span className="text-sm text-sepia-600">{t.maps(list.length)}</span>
              </h2>
              {withImg.length > 0 && (
                <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {withImg.map((c) => (
                    <figure key={c.slug} id={c.slug} className="flex flex-col">
                      <a href={c.img} target="_blank" rel="noopener" title={t.open} className="block overflow-hidden rounded border border-sepia-200 bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={c.thumb}
                          alt={`${c.title}, ${dateText(c, t)}`}
                          width={c.w}
                          height={c.h}
                          loading="lazy"
                          className="h-64 w-full object-contain"
                        />
                      </a>
                      <figcaption className="mt-2 text-sm">
                        <div className="font-medium text-ink">{dateText(c, t)}</div>
                        <div className="text-sepia-800" dir="auto">{c.title}</div>
                        <div className="mt-1 text-sepia-600">
                          {t.source} :{" "}
                          <a href={c.url} target="_blank" rel="noopener" className="underline decoration-sepia-300 underline-offset-2 hover:text-ink">
                            {c.source}
                          </a>
                        </div>
                        {c.dictionary && (
                          <div className="mt-1 text-sepia-700">
                            {t.streets}{" "}
                            <Link href="/rues" className="underline decoration-sepia-300 underline-offset-2 hover:text-ink">
                              {t.streetsLink}
                            </Link>
                          </div>
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {posted.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium uppercase tracking-wide text-sepia-600">{t.posted}</h3>
                  <ul className="mt-2 divide-y divide-sepia-200 border-y border-sepia-200 text-sm">
                    {posted.map((c) => (
                      <li key={c.slug} id={c.slug} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-4">
                        <span className="w-16 shrink-0 font-medium text-ink">{dateText(c, t)}</span>
                        <a href={c.url} target="_blank" rel="noopener" className="text-sepia-800 underline decoration-sepia-300 underline-offset-2 hover:text-ink" dir="auto">
                          {c.title}
                        </a>
                        <span className="text-sepia-600 sm:ms-auto">{c.source}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </PageShell>
      <SiteFooter locale={locale} />
    </>
  );
}
