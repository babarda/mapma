import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import "@/components/artdeco/art-deco.css";
import { artDecoFonts } from "@/components/artdeco/fonts";
import "@/components/artdeco/maps/maps.css";
import { VIEWS } from "@/components/artdeco/maps/views";
import { Img, Street } from "@/components/artdeco/parts";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import { getBuildings, getSection, getSizes, imageUrl } from "@/lib/artDeco";
import { getPlaces, placeName } from "@/lib/places";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";

type Props = { params: { locale: string } };

export async function generateMetadata({ params: { locale } }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "ArtDeco" });
  const title = t("metaTitle");
  const description = t("metaDescription");
  const images = [imageUrl("assayag")];
  return {
    title: { absolute: title },
    description,
    alternates: alternatesFor(locale, "/art-deco"),
    openGraph: { type: "website", siteName: "MAPMA", url: absoluteUrl(locale, "/art-deco"), title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function ArtDecoPage({ params: { locale } }: Props) {
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "ArtDeco" });
  const tm = await getTranslations({ locale, namespace: "ArtMap" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const tb = await getTranslations({ locale, namespace: "Place" });
  const section = getSection();
  const inPhotos = (await getPlaces()).list.filter((h) => h.k);
  const buildings = getBuildings();
  const sizes = getSizes();
  const streets = [];
  for (let i = 0; i < buildings.length; i += 5) streets.push(buildings.slice(i, i + 5));
  return (
    <div className={`ad ${artDecoFonts}`}>
      <SiteHeader locale={locale} active="artDeco" />
      <main className="ad-art">
        <div className="ad-in ad-crumb">
          <Breadcrumbs locale={locale} items={[{ name: tn("map"), href: "/" }, { name: tn("artDeco") }]} />
        </div>
        <article className="ad-in" lang="fr" dir="ltr">
          <div className="ad-hd">
            <h1>
              Casablanca
              <br />
              Art déco
            </h1>
            <p>{section.intro}</p>
          </div>
          <nav className="ad-maps" aria-label={tm("views")} lang={locale}>
            {VIEWS.map((v) => (
              <Link key={v.key} href={v.href}>
                <span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/art-deco/map/${v.img}.webp?v=2`} alt="" width={1600} height={900} />
                </span>
                <b dir="auto">{tm(`${v.key}Name`)}</b>
                <p dir="auto">{tm(`${v.key}Card`)}</p>
              </Link>
            ))}
          </nav>
          {streets.map((s) => (
            <Street key={s[0].slug} buildings={s} />
          ))}
          <section className="ad-sec">
            <h2 lang={locale}>{t("buildings")}</h2>
            <ul className="ad-list">
              {buildings.map((b) => (
                <li key={b.slug}>
                  <Link href={`/art-deco/${b.slug}`}>
                    <b>{b.name}</b>
                    <span>
                      {b.architect}, {b.years}
                    </span>
                    <p>{b.summary}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="ad-sec">
            <h2 lang={locale} dir="auto">
              {tb("district")}
            </h2>
            <ul className="ad-arch" lang={locale}>
              {inPhotos.map((h) => (
                <li key={h.slug}>
                  <Link href={`/place/${h.slug}`} prefetch={false}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={h.cover.thumbnailUrl} alt="" loading="lazy" />
                    <b dir="auto">{placeName(h, locale)}</b>
                    <span dir="auto">
                      {h.from == null
                        ? tb("count", { count: h.photos.length })
                        : h.from === h.to
                          ? tb("ourPhotosOne", { count: h.photos.length, year: h.from })
                          : tb("ourPhotos", { count: h.photos.length, from: h.from, to: h.to ?? "" })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="ad-sec">
            <h2 lang={locale}>{t("papers")}</h2>
            <div className="ad-papers">
              {section.papers.map((p) => (
                <Link
                  key={p.img}
                  href={`/art-deco/${p.slug}`}
                  style={{ flex: `${(sizes[p.img][0] / sizes[p.img][1]).toFixed(3)} 1 0` }}
                >
                  <Img name={p.img} alt={p.title} />
                  <span className="ad-cap" style={{ display: "block" }}>
                    <b>{p.title}</b>
                    {p.date}
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <p className="ad-more" lang={locale} dir="auto">
            {t("share")} <Link href="/contribute">{t("shareLink")}</Link>
          </p>
        </article>
      </main>
      <SiteFooter locale={locale} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Casablanca Art déco",
          description: section.intro,
          inLanguage: "fr",
          url: absoluteUrl(locale, "/art-deco"),
          image: SITE_URL + imageUrl("assayag"),
          hasPart: buildings.map((b) => ({
            "@type": "Article",
            headline: b.name,
            url: absoluteUrl(locale, `/art-deco/${b.slug}`),
          })),
        }}
      />
    </div>
  );
}
