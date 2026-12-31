import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";

import { Link } from "@/i18n/navigation";
import Comments from "@/components/photo/Comments";
import { SeriesLine, SeriesProvider, SeriesStage } from "@/components/places/Series";
import {
  Breadcrumbs,
  JsonLd,
  PageShell,
  PhotoGrid,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { findPhotoBySlug, getIndex } from "@/lib/archive";
import { PENDING_TAG, isPending } from "@/lib/pending";
import { getPlaces, placePhoto, placeRef } from "@/lib/places";
import { fold } from "@/lib/placeTypes";
import {
  absoluteUrl,
  alternatesFor,
  categoryKey,
  contributorOf,
  creditOf,
  decadeOf,
  decadeSlug,
  localePath,
  photoPath,
  photoSlug,
  slugify,
  storyOf,
  yearText,
} from "@/lib/seo";
import { shareMeta } from "@/lib/share";

// Static export: one HTML file per verified photo and locale. Old slugs of a
// renamed photo are redirected by functions/_middleware.js (id prefix map).
export const dynamicParams = false;

export async function generateStaticParams() {
  const idx = await getIndex();
  return idx.photos.map((p) => ({ slug: photoSlug(p) }));
}

type Params = { locale: string; slug: string };

function describe(
  p: { description: string | null; city: string; year: number | null },
  fallback: string,
): string {
  const d = storyOf(p);
  if (d.length >= 60) return d.length > 158 ? `${d.slice(0, 155).replace(/\s+\S*$/, "")}...` : d;
  return d ? `${d} ${fallback}`.slice(0, 158) : fallback;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const photo = await findPhotoBySlug(params.slug);
  if (!photo) return {};
  const t = await getTranslations({ locale: params.locale, namespace: "PhotoPage" });
  const y = yearText(photo);
  const title = y && !photo.title.includes(String(photo.year)) ? `${photo.title} (${y})` : photo.title;
  const description = describe(
    photo,
    t("metaFallback", { city: photo.city, year: y ? `, ${y}` : "" }),
  );
  const path = photoPath(photo);
  return {
    title,
    description,
    alternates: alternatesFor(params.locale, path),
    ...shareMeta({ locale: params.locale, path, title, description, type: "article", image: { url: photo.imageUrl, alt: photo.title } }),
  };
}

export default async function PhotoPage({ params }: { params: Params }) {
  setRequestLocale(params.locale);
  const photo = await findPhotoBySlug(params.slug);
  if (!photo) notFound();
  // Old or edited titles: send visitors and crawlers to the current slug.
  if (decodeURIComponent(params.slug) !== photoSlug(photo)) {
    permanentRedirect(localePath(params.locale, photoPath(photo)));
  }

  const idx = await getIndex();
  const t = await getTranslations({ locale: params.locale, namespace: "PhotoPage" });
  const tn = await getTranslations({ locale: params.locale, namespace: "Nav" });
  const th = await getTranslations({ locale: params.locale, namespace: "Hub" });
  const tcat = await getTranslations({ locale: params.locale, namespace: "Categories" });
  const tp = await getTranslations({ locale: params.locale, namespace: "Photo" });

  const citySlug = idx.citySlug.get(photo.city);
  const cityHub = citySlug ? idx.cities.find((h) => h.slug === citySlug) : undefined;
  const decade = decadeOf(photo);
  const decadeHub = decade != null ? idx.decades.find((h) => h.slug === decadeSlug(decade)) : undefined;
  const contributor = contributorOf(photo.source);
  const contributorSlug = contributor ? slugify(contributor) : null;
  const circa = params.locale === "fr" ? "vers" : params.locale === "ar" ? "حوالي" : "c.";
  const y = yearText(photo, circa);

  // The series of the page: the building or place on the photo, else its city.
  const tb = await getTranslations({ locale: params.locale, namespace: "Place" });
  const places = (await getPlaces()).of.get(photo.id) ?? [];
  const cityPhotos = cityHub?.photos ?? [];
  const sequence = places[0]?.photos ?? cityPhotos;
  const pos = sequence.findIndex((p) => p.id === photo.id);
  // Earlier and later cards, for a photo without a place.
  const earlier = !places.length && pos > 0 ? sequence[pos - 1] : null;
  const later = !places.length && pos >= 0 && pos < sequence.length - 1 ? sequence[pos + 1] : null;
  // The viewer of this page holds the eight photos before and after.
  const start = Math.max(0, pos - 8);
  const near = pos >= 0 ? sequence.slice(start, pos + 9) : [photo];

  // Related: the same years in the same city, beyond the places of the photo;
  // without a place, a shared subject comes first.
  const firstTopic = places.length ? undefined : photo.tags.map(slugify).find((s) => idx.topicSlugs.has(s));
  const topicHub = firstTopic ? idx.topics.find((h) => h.slug === firstTopic) : undefined;
  const seen = new Set([photo.id, ...(places[0]?.photos ?? []).map((p) => p.id)]);
  const related = [
    ...(topicHub?.photos ?? []),
    ...cityPhotos.filter((p) => decadeOf(p) === decade),
    ...cityPhotos,
  ]
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .slice(0, 8);

  const story = storyOf(photo);
  const credit = creditOf(photo);
  const url = absoluteUrl(params.locale, photoPath(photo));
  const ld = {
    "@context": "https://schema.org",
    "@type": "Photograph",
    "@id": url,
    url,
    name: photo.title,
    ...(story ? { description: story } : {}),
    inLanguage: "fr",
    ...(photo.year != null ? { dateCreated: String(photo.year) } : {}),
    image: {
      "@type": "ImageObject",
      contentUrl: photo.imageUrl,
      thumbnailUrl: photo.thumbnailUrl,
      ...(credit ? { creditText: credit } : {}),
    },
    contentLocation: {
      "@type": "Place",
      name: photo.city,
      address: { "@type": "PostalAddress", addressLocality: photo.city, addressCountry: "MA" },
      geo: isPending(photo) ? undefined : { "@type": "GeoCoordinates", latitude: photo.lat, longitude: photo.lng },
    },
    keywords: [...photo.categories, ...photo.tags].join(", "),
    ...(contributor ? { contributor: { "@type": "Person", name: contributor } } : {}),
    isPartOf: { "@type": "WebSite", name: "MAPMA", url: "https://mapma.org/" },
  };

  return (
    <>
      <SiteHeader locale={params.locale} />
      <PageShell>
        <Breadcrumbs
          locale={params.locale}
          items={[
            { name: tn("home"), href: "/" },
            { name: tn("cities"), href: "/cities" },
            ...(citySlug ? [{ name: photo.city, href: `/city/${citySlug}` }] : [{ name: photo.city }]),
            { name: photo.title },
          ]}
        />

        <SeriesProvider
          id={photo.id}
          places={places.map((h) => placeRef(h, params.locale))}
          near={near.map((p) => placePhoto(p))}
          offset={pos >= 0 ? start : 0}
          total={pos >= 0 ? sequence.length : 1}
        >
          <article className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <figure className="self-start overflow-hidden rounded-xl border border-sepia-200 bg-ink/5 shadow-frame">
              <SeriesStage alt={`${photo.title}, ${photo.city}${y ? `, ${y}` : ""}`} />
              {credit && (
                <figcaption className="border-t border-sepia-200 bg-parchment px-4 py-2 text-xs italic text-ink/60">
                  {credit}
                </figcaption>
              )}
            </figure>

            <div>
              <h1 className="font-display text-3xl leading-tight text-ink" lang="fr">
                {photo.title}
              </h1>
              {story && (
                <p className="mt-3 text-sm leading-relaxed text-ink/80" lang="fr">
                  {story}
                </p>
              )}

              <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                {y && (
                  <>
                    <dt className="text-sepia-600">{t("date")}</dt>
                    <dd className="text-ink">{y}</dd>
                  </>
                )}
                <dt className="text-sepia-600">{t("place")}</dt>
                <dd className="text-ink">
                  {citySlug ? (
                    <Link href={`/city/${citySlug}`} className="underline-offset-2 hover:underline">
                      {photo.city}
                    </Link>
                  ) : (
                    photo.city
                  )}
                </dd>
                {places.length > 0 && (
                  <>
                    <dt className="text-sepia-600">{tb("onThisPhoto")}</dt>
                    <dd className="text-ink">
                      {places.map((h) => {
                        const r = placeRef(h, params.locale);
                        return (
                          <Link key={r.slug} href={`/place/${r.slug}`} className="block underline-offset-2 hover:underline">
                            {r.name}, <span className="text-sepia-700">{tb("count", { count: r.n })}</span>
                          </Link>
                        );
                      })}
                    </dd>
                  </>
                )}
                {decadeHub && decade != null && (
                  <>
                    <dt className="text-sepia-600">{t("decade")}</dt>
                    <dd>
                      <Link href={`/decade/${decadeHub.slug}`} className="text-ink underline-offset-2 hover:underline">
                        {th("decadeLabel", { decade })}
                      </Link>
                    </dd>
                  </>
                )}
                {photo.categories.length > 0 && (
                  <>
                    <dt className="text-sepia-600">{t("themes")}</dt>
                    <dd className="text-ink">
                      {photo.categories.map((c, i) => {
                        const s = categoryKey(c);
                        const has = idx.themes.some((h) => h.slug === s);
                        return (
                          <span key={c}>
                            {i > 0 && " · "}
                            {has ? (
                              <Link href={`/theme/${s}`} className="underline-offset-2 hover:underline">
                                {tcat(s)}
                              </Link>
                            ) : (
                              tcat(s)
                            )}
                          </span>
                        );
                      })}
                    </dd>
                  </>
                )}
                {photo.tags.length > 0 && (
                  <>
                    <dt className="text-sepia-600">{t("subjects")}</dt>
                    <dd className="text-ink" lang="fr">
                      {photo.tags.map((tag, i) => {
                        const s = slugify(tag);
                        const place = places.find((h) => h.alias.includes(fold(tag)));
                        return (
                          <span key={`${tag}-${i}`}>
                            {i > 0 && " · "}
                            {place || idx.topicSlugs.has(s) ? (
                              <Link href={place ? `/place/${place.slug}` : `/topic/${s}`} className="underline-offset-2 hover:underline">
                                {tag}
                              </Link>
                            ) : (
                              tag
                            )}
                          </span>
                        );
                      })}
                    </dd>
                  </>
                )}
                {contributor && (
                  <>
                    <dt className="text-sepia-600">{t("sharedBy")}</dt>
                    <dd className="text-ink">
                      {contributorSlug && idx.contributorSlugs.has(contributorSlug) ? (
                        <Link href={`/contributor/${contributorSlug}`} className="underline-offset-2 hover:underline">
                          {contributor}
                        </Link>
                      ) : (
                        contributor
                      )}
                    </dd>
                  </>
                )}
              </dl>

              {isPending(photo) ? (
                <Link
                  href="/a-localiser"
                  prefetch={false}
                  className="mt-6 inline-flex items-center gap-2 rounded-full border border-sepia-400 px-4 py-2 text-sm font-medium text-sepia-800 transition hover:bg-sepia-100"
                >
                  <MapPin className="h-4 w-4" /> {PENDING_TAG}
                </Link>
              ) : (
              <a
                href={`${localePath(params.locale, "/")}?photo=${photo.id.slice(0, 8)}`}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-sepia-700 px-4 py-2 text-sm font-medium text-parchment transition hover:bg-sepia-800"
              >
                <MapPin className="h-4 w-4" /> {t("onMap")}
              </a>
              )}

              {(earlier || later) && (
                <nav className="mt-6 grid grid-cols-2 gap-3 border-t border-sepia-200 pt-4 text-sm">
                  {earlier ? (
                    <Link href={photoPath(earlier)} prefetch={false} rel="prev" className="group">
                      <span className="flex items-center gap-1 text-sepia-700">
                        <ChevronLeft className="h-4 w-4 shrink-0 rtl:rotate-180" /> {t("earlier")}
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={earlier.thumbnailUrl} alt="" loading="lazy" className="mt-2 aspect-[4/3] w-full rounded object-cover" />
                      <span lang="fr" className="mt-1 line-clamp-2 text-ink group-hover:underline">{earlier.title}</span>
                    </Link>
                  ) : (
                    <span />
                  )}
                  {later && (
                    <Link href={photoPath(later)} prefetch={false} rel="next" className="group text-end">
                      <span className="flex items-center justify-end gap-1 text-sepia-700">
                        {t("later")} <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={later.thumbnailUrl} alt="" loading="lazy" className="mt-2 aspect-[4/3] w-full rounded object-cover" />
                      <span lang="fr" className="mt-1 line-clamp-2 text-ink group-hover:underline">{later.title}</span>
                    </Link>
                  )}
                </nav>
              )}
              <p className="sr-only">{tp("openPage")}</p>
            </div>
          </article>
          <SeriesLine />
        </SeriesProvider>

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display text-2xl text-ink">
              {topicHub ? t("sameSubject", { topic: topicHub.name }) : places.length && decade != null
                  ? tb("sameYears", { city: photo.city, decade: th("decadeLabel", { decade }) })
                  : t("related", { city: photo.city })}
            </h2>
            <div className="mt-4">
              <PhotoGrid photos={related} />
            </div>
            {citySlug && (
              <p className="mt-4 text-sm">
                <Link href={`/city/${citySlug}`} className="text-sepia-700 hover:text-ink hover:underline">
                  {t("allOf", { city: photo.city })} →
                </Link>
              </p>
            )}
          </section>
        )}

        <section className="mt-12 max-w-3xl">
          <Comments photoId={photo.id} />
        </section>
      </PageShell>
      <JsonLd data={ld} />
    </>
  );
}
