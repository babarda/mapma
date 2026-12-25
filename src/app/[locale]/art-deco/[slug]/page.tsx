import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import "@/components/artdeco/art-deco.css";
import Zoom from "@/components/artdeco/Zoom";
import { artDecoFonts } from "@/components/artdeco/fonts";
import { Fig, Img, Rich, Rows } from "@/components/artdeco/parts";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import { archivePhotosOf, getBuildings, getSection, imageUrl, plain } from "@/lib/artDeco";
import { SITE_URL, absoluteUrl, alternatesFor, photoPath, yearText } from "@/lib/seo";

type Props = { params: { locale: string; slug: string } };

const MAX_ARCHIVE = 12;

export const dynamicParams = false;

export function generateStaticParams() {
  return getSection().buildings.map((slug) => ({ slug }));
}

export async function generateMetadata({ params: { locale, slug } }: Props): Promise<Metadata> {
  const b = getBuildings().find((x) => x.slug === slug);
  if (!b) return {};
  const path = `/art-deco/${slug}`;
  const title = `${b.name}, Casablanca Art déco | MAPMA`;
  const images = [imageUrl(b.lead.img)];
  return {
    title: { absolute: title },
    description: b.summary,
    alternates: alternatesFor(locale, path),
    openGraph: { type: "article", siteName: "MAPMA", url: absoluteUrl(locale, path), title, description: b.summary, images },
    twitter: { card: "summary_large_image", title, description: b.summary, images },
  };
}

export default async function BuildingPage({ params: { locale, slug } }: Props) {
  setRequestLocale(locale);
  const all = getBuildings();
  const i = all.findIndex((x) => x.slug === slug);
  if (i < 0) notFound();
  const b = all[i];
  const prev = all[(i + all.length - 1) % all.length];
  const next = all[(i + 1) % all.length];
  const t = await getTranslations({ locale, namespace: "ArtDeco" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const { photos, topic } = await archivePhotosOf(b);
  const updated = new Date(`${b.updated}T12:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-MA" : locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const path = `/art-deco/${slug}`;

  return (
    <div className={`ad ${artDecoFonts}`}>
      <SiteHeader locale={locale} active="artDeco" />
      <main className="ad-art">
        <div className="ad-in ad-crumb">
          <Breadcrumbs
            locale={locale}
            items={[{ name: tn("map"), href: "/" }, { name: tn("artDeco"), href: "/art-deco" }, { name: b.name }]}
          />
        </div>
        <Zoom labels={{ close: t("close"), prev: t("prevPhoto"), next: t("nextPhoto") }}>
          <article className="ad-in" lang="fr" dir="ltr">
            <header className="ad-bh">
              <h1 className="ad-name">{b.name}</h1>
              <p>
                <b>
                  {b.architect}, {b.years}
                </b>
                {b.address}
              </p>
            </header>
            <div className="ad-row ad-lead">
              <Fig f={b.lead} eager tall={720} />
              <div className="ad-tx">
                {b.lead.p.map((p) => (
                  <p key={p}>
                    <Rich>{p}</Rich>
                  </p>
                ))}
              </div>
            </div>
            <dl className="ad-facts">
              {b.facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <Rows rows={b.rows} />

            <section className="ad-sec">
              <h2 lang={locale}>{t("look")}</h2>
              <ul className="ad-look">
                {b.look.map((l, n) => (
                  <li key={l.text}>
                    <a href={imageUrl(l.img)} data-zoom="" data-cap={plain(l.text)}>
                      <Img name={`d_${b.slug}_${n + 1}`} alt={plain(l.text)} />
                    </a>
                    <p>
                      <Rich>{l.text}</Rich>
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            {b.documents.length > 0 && (
              <section className="ad-sec">
                <h2 lang={locale}>{t("documents")}</h2>
                <div className={`ad-docs${b.documents.length === 1 ? " one" : ""}`}>
                  {b.documents.map((d) => (
                    <figure key={d.img} className="ad-doc">
                      <a href={imageUrl(d.img)} data-zoom="" data-cap={`${plain(d.title)}. ${plain(d.date)}.`}>
                        <Img name={d.img} alt={plain(d.title)} />
                      </a>
                      <figcaption>
                        <b>
                          <Rich>{d.title}</Rich>
                        </b>
                        <Rich>{d.date}</Rich>
                        <p>
                          <Rich>{d.text}</Rich>
                        </p>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )}

            {photos.length > 0 && (
              <section className="ad-sec">
                <h2 lang={locale}>{t("archive")}</h2>
                <ul className="ad-arch">
                  {photos.slice(0, MAX_ARCHIVE).map((p) => {
                    const y = yearText(p, "vers");
                    return (
                      <li key={p.id}>
                        <Link href={photoPath(p)}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.thumbnailUrl} alt={p.title} loading="lazy" />
                          <span className="ad-cap">
                            {p.title}
                            {y && !p.title.includes(String(p.year)) ? `, ${y}` : ""}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {topic && photos.length > MAX_ARCHIVE && (
                  <p className="ad-more" lang={locale} dir="auto">
                    <Link href={`/topic/${topic}`}>{t("allPhotos")}</Link>
                  </p>
                )}
              </section>
            )}

            <section className="ad-sec ad-end">
              <div>
                <h2 lang={locale}>{t("sources")}</h2>
                <ul className="ad-src">
                  {b.sources.map((s) => (
                    <li key={s.t}>
                      {s.u ? (
                        <a href={s.u}>
                          <Rich>{s.t}</Rich>
                        </a>
                      ) : (
                        <Rich>{s.t}</Rich>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="ad-more" lang={locale} dir="auto">
                <p>
                  {t("share")} <Link href="/contribute">{t("shareLink")}</Link>
                </p>
                <p>{t("updated", { date: updated })}</p>
              </div>
            </section>

            <nav className="ad-pn" aria-label={t("buildings")}>
              <Link href={`/art-deco/${prev.slug}`}>
                <span lang={locale}>{t("prevBuilding")}</span>
                <b>{prev.name}</b>
              </Link>
              <Link href={`/art-deco/${next.slug}`}>
                <span lang={locale}>{t("nextBuilding")}</span>
                <b>{next.name}</b>
              </Link>
            </nav>
          </article>
        </Zoom>
      </main>
      <SiteFooter locale={locale} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: `${b.name}, ${b.architect}, ${b.years}`,
          description: b.summary,
          inLanguage: "fr",
          image: SITE_URL + imageUrl(b.lead.img),
          datePublished: "2026-12-25",
          dateModified: b.updated,
          author: { "@type": "Organization", name: "MAPMA", url: SITE_URL },
          publisher: { "@type": "Organization", name: "MAPMA", url: SITE_URL },
          mainEntityOfPage: absoluteUrl(locale, path),
          about: { "@type": "LandmarksOrHistoricalBuildings", name: b.name, address: `${b.address}, Casablanca` },
        }}
      />
    </div>
  );
}
