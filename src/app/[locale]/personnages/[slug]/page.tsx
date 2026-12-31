import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import "@/components/personnages/personnages.css";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import { getPersonnage, getPersonnages, personnageImg, coverOf } from "@/lib/personnages";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";

// Personnages: one page per person, every picture oldest first. Author: Badr Abardazzou, 2026-12-30.

type Props = { params: { locale: string; slug: string } };

export const dynamicParams = false;

export function generateStaticParams() {
  return getPersonnages().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params: { locale, slug } }: Props): Promise<Metadata> {
  const p = getPersonnage(slug);
  if (!p) return {};
  const path = `/personnages/${slug}`;
  const t = await getTranslations({ locale, namespace: "Personnages" });
  const name = locale === "ar" && p.nameAr ? p.nameAr : p.name;
  const title = t("personTitle", { name });
  const description = locale === "fr" ? p.summary : t("personDescription", { name }); // the life text is French, the share text speaks the page language
  const images = [`${SITE_URL}${personnageImg((coverOf(p) ?? p.photos[0]).img)}`];
  return {
    title: { absolute: title },
    description,
    alternates: alternatesFor(locale, path),
    openGraph: { type: "profile", siteName: "MAPMA", url: absoluteUrl(locale, path), title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function PersonnagePage({ params: { locale, slug } }: Props) {
  setRequestLocale(locale);
  const p = getPersonnage(slug);
  if (!p) notFound();
  const t = await getTranslations({ locale, namespace: "Personnages" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const photos = [...p.photos].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  return (
    <div className="pn">
      <SiteHeader locale={locale} active="personnages" />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Person",
          name: p.name,
          ...(p.nameAr ? { alternateName: p.nameAr } : {}),
          ...(p.born ? { birthDate: p.born } : {}),
          ...(p.died ? { deathDate: p.died } : {}),
          description: p.summary,
          image: photos.map((x) => `${SITE_URL}${personnageImg(x.img)}`),
          url: absoluteUrl(locale, `/personnages/${p.slug}`),
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Breadcrumbs
          locale={locale}
          items={[{ name: tn("map"), href: "/" }, { name: tn("personnages"), href: "/personnages" }, { name: p.name }]}
        />
        <article lang="fr" dir="ltr">
          <div className="pp">
            <div>
              <h1 className="mt-4">{p.name}</h1>
              {p.nameAr && (
                <p className="pw-ar mt-1 text-xl" lang="ar" dir="rtl">
                  {p.nameAr}
                </p>
              )}
              <p className="pn-intro">{p.summary}</p>
            </div>
            <dl className="pp-facts mt-4">
              {p.facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <h2 className="pw-gh mt-10" lang={locale}>
            {photos.length === 1 ? t("photo1") : t("photos", { n: photos.length })}
          </h2>
          <div className="pp-photos">
            {photos.map((x) => (
              <figure key={x.img}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={personnageImg(x.img)} alt={x.cap} width={x.w} height={x.h} loading="lazy" />
                <figcaption>
                  {x.cap}
                  {x.date ? ` (${x.date})` : ""}
                  <span className="pp-cr">
                    {x.credit.url ? <a href={x.credit.url}>{x.credit.who}</a> : x.credit.who}
                    {x.credit.licence ? `, ${x.credit.licence}` : ""}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          {p.sources.length > 0 && (
            <p className="pp-src" lang={locale}>
              {t("sources")}{" "}
              {p.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && " · "}
                  <a href={s.url}>{s.label}</a>
                </span>
              ))}
            </p>
          )}
          <p className="mt-8" lang={locale}>
            <Link href="/personnages" className="underline">
              {t("back")}
            </Link>
          </p>
        </article>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
