import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import Decades from "@/components/places/Decades";
import { Breadcrumbs, HubList, JsonLd, PageShell, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { getIndex } from "@/lib/archive";
import { getMap } from "@/lib/artDeco";
import { getPlaces, placeName, placePhoto } from "@/lib/places";
import { absoluteUrl, alternatesFor, localePath, photoPath, slugify } from "@/lib/seo";

type Props = { params: { locale: string; slug: string } };

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getPlaces()).list.map((h) => ({ slug: h.slug }));
}

async function textsOf(locale: string, slug: string) {
  const { bySlug, list } = await getPlaces();
  const h = bySlug.get(slug);
  if (!h) return null;
  const t = await getTranslations({ locale, namespace: "Place" });
  const name = placeName(h, locale);
  const v = { count: h.photos.length, name, city: h.city, from: h.from ?? "", to: h.to ?? "" };
  const intro = h.from == null ? t("introUndated", v) : h.from === h.to ? t("introOne", v) : t("intro", v);
  return { h, list, bySlug, t, name, intro };
}

export async function generateMetadata({ params: { locale, slug } }: Props): Promise<Metadata> {
  const x = await textsOf(locale, slug);
  if (!x) return {};
  const title = x.t("metaTitle", { name: x.name, city: x.h.city });
  const path = `/place/${slug}`;
  return {
    title,
    description: x.intro,
    alternates: alternatesFor(locale, path),
    openGraph: {
      title,
      description: x.intro,
      url: absoluteUrl(locale, path),
      images: [{ url: x.h.cover.imageUrl, alt: x.h.cover.title }],
    },
  };
}

export default async function PlacePage({ params: { locale, slug } }: Props) {
  setRequestLocale(locale);
  const x = await textsOf(locale, slug);
  if (!x) notFound();
  const { h, list, bySlug, t, name, intro } = x;
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const tm = await getTranslations({ locale, namespace: "ArtMap" });
  const citySlug = (await getIndex()).citySlug.get(h.photos[0].city);

  // The 40 buildings of the art deco maps carry their own facts.
  const b = h.k ? getMap(locale).items.find((i) => i.k === h.k) : undefined;
  const facts: [string, string][] = [];
  if (h.old) facts.push([t("formerly"), h.old]);
  if (b?.architect) facts.push([tm(b.architects.length > 1 ? "architectsLabel" : "architect"), b.architect]);
  if (b?.date && !b.dated) facts.push([tm("date"), b.date]);
  if (b) facts.push(...b.facts);
  if (b?.address) facts.push([t("address"), b.address]);

  const near = h.near.slice(0, 12).map((n) => {
    const o = bySlug.get(n.slug)!;
    return { href: `/place/${o.slug}`, name: placeName(o, locale), count: n.n };
  });
  const same = list
    .filter((o) => o.kind === h.kind && o.city === h.city && o.slug !== h.slug)
    .slice(0, 12)
    .map((o) => ({ href: `/place/${o.slug}`, name: placeName(o, locale), count: o.photos.length }));

  const url = absoluteUrl(locale, `/place/${slug}`);
  const link = "underline decoration-sepia-300 underline-offset-4 hover:decoration-ink";
  return (
    <>
      <SiteHeader locale={locale} active="places" />
      <PageShell>
        <Breadcrumbs
          locale={locale}
          items={[
            { name: tn("home"), href: "/" },
            { name: tn("places"), href: "/places" },
            { name: h.city, ...(citySlug ? { href: `/city/${citySlug}` } : {}) },
            { name },
          ]}
        />
        <div className="mt-4 grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={h.cover.imageUrl}
              alt={h.cover.title}
              fetchPriority="high"
              className="max-h-[420px] w-full rounded bg-sepia-100 object-cover"
            />
            <figcaption lang="fr" dir="auto" className="mt-2 text-xs leading-relaxed text-ink/60">
              {h.cover.title}
              {h.cover.year != null && !h.cover.title.includes(String(h.cover.year)) && `, ${h.cover.year}`}
            </figcaption>
          </figure>
          <div>
            <p className="text-sm text-sepia-600">
              {t(`kind_${h.kind}`)}{locale === "ar" ? "، " : ", "}{h.city}
            </p>
            <h1 className="mt-1 font-display text-3xl leading-tight text-ink sm:text-4xl">{name}</h1>
            <p className="mt-3 text-base leading-relaxed text-ink/80">{intro}</p>
            {b?.text && (
              <p lang={b.slug && locale === "fr" ? "fr" : undefined} className="mt-3 text-base leading-relaxed text-ink/80">
                {b.text}
              </p>
            )}
            {facts.length > 0 && (
              <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-sepia-600">{k}</dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink">
              {b?.slug && (
                <Link href={`/art-deco/${b.slug}`} className={`py-1.5 font-semibold ${link}`}>
                  {tm("open")}
                </Link>
              )}
              <a href={`${localePath(locale, "/")}?place=${slug}`} className={`py-1.5 ${link}`}>
                {t("onMap")}
              </a>
              {b && (
                <Link href={`/art-deco/carte#${b.k}`} className={`py-1.5 ${link}`}>
                  {t("in3d")}
                </Link>
              )}
            </p>
          </div>
        </div>

        <Decades slug={slug} photos={h.photos.map((p) => placePhoto(p))} cover={h.cover.id} />

        <div className="mt-14 grid gap-10 border-t border-sepia-200 pt-8 lg:grid-cols-2">
          {near.length > 0 && (
            <section>
              <h2 className="font-display text-xl text-ink">{t("alsoSeen")}</h2>
              <div className="mt-3 [&_ul]:lg:grid-cols-2">
                <HubList items={near} />
              </div>
            </section>
          )}
          {same.length > 0 && (
            <section>
              <h2 className="font-display text-xl text-ink">
                {t(`kinds_${h.kind}`)}{locale === "ar" ? "، " : ", "}{h.city}
              </h2>
              <div className="mt-3 [&_ul]:lg:grid-cols-2">
                <HubList items={same} />
              </div>
              <p className="mt-3 text-sm">
                <a
                  href={`${localePath(locale, "/places")}?kind=${h.kind}&city=${slugify(h.city)}`}
                  className={`inline-block py-1.5 text-ink ${link}`}
                >
                  {t("allKind")}
                </a>
              </p>
            </section>
          )}
        </div>
      </PageShell>
      <SiteFooter locale={locale} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "@id": url,
          url,
          name: t("metaTitle", { name, city: h.city }),
          description: intro,
          image: h.cover.imageUrl,
          isPartOf: { "@type": "WebSite", name: "MAPMA", url: "https://mapma.org/" },
          about: {
            "@type": "Place",
            name,
            ...(h.old ? { alternateName: h.old.split(", ") } : {}),
            address: {
              "@type": "PostalAddress",
              ...(b?.address ? { streetAddress: b.address } : {}),
              addressLocality: h.city,
              addressCountry: "MA",
            },
          },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: h.photos.length,
            itemListElement: h.photos.slice(0, 30).map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: absoluteUrl(locale, photoPath(p)),
              name: p.title,
            })),
          },
        }}
      />
    </>
  );
}
