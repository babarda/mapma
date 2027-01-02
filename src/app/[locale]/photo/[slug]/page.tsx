import type { Metadata } from "next";
import type { ReactNode } from "react";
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
import { personLabel, personnageOf, streetSlug, tradeLabel } from "@/lib/facets";
import type { Photo } from "@/lib/types";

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

  // Facets of the photo (trade, credit, person, series, format), each linked to
  // its page when the archive holds at least two photos of it.
  const L = params.locale;
  const hubOf = (list: typeof idx.cities, slug: string) => list.find((h) => h.slug === slug);
  const trades = (photo.trades ?? []).map((s) => ({ slug: s, name: tradeLabel(s, L), hub: hubOf(idx.metiers, s) }));
  const people = (photo.people ?? []).map((s) => ({ slug: s, name: personLabel(s), hub: hubOf(idx.personnes, s) }));
  const phot = photo.photographer ? { name: photo.photographer, hub: hubOf(idx.photographes, slugify(photo.photographer)) } : null;
  const pub = photo.publisher ? { name: photo.publisher, hub: hubOf(idx.photographes, slugify(photo.publisher)) } : null;
  const coll = photo.collection ? { name: photo.collection, hub: hubOf(idx.collections, slugify(photo.collection)) } : null;
  const street = photo.street ? { name: photo.street, old: photo.street_old ?? null, hub: hubOf(idx.rues, streetSlug(photo)) } : null;
  const formatHub = photo.orientation ? hubOf(idx.formats, photo.orientation) : undefined;
  const typeHub = photo.kind ? hubOf(idx.types, photo.kind) : undefined;

  // Sideways links: only through a tag the two photos share, a few per group.
  const others = (list: Photo[] | undefined, keep: (p: Photo) => boolean = () => true) =>
    (list ?? []).filter((p) => p.id !== photo.id && keep(p));
  const onePer = <K,>(list: Photo[], key: (p: Photo) => K, n = 4) => {
    const seenKeys = new Set<K>();
    return list.filter((p) => {
      const k = key(p);
      if (seenKeys.has(k)) return false;
      seenKeys.add(k);
      return true;
    }).slice(0, n);
  };
  const sideways: { key: string; title: string; photos: Photo[]; href: string }[] = [];
  if (places[0]) {
    const other = onePer(others(places[0].photos, (p) => decadeOf(p) != null && decadeOf(p) !== decade), (p) => decadeOf(p));
    if (other.length) {
      sideways.push({ key: "place", title: t("samePlaceOtherDecades", { place: placeRef(places[0], L).name }), photos: other, href: `/place/${places[0].slug}` });
    }
  }
  for (const c of [phot, pub]) {
    if (!c?.hub) continue;
    const other = others(c.hub.photos).slice(0, 4);
    if (other.length) {
      sideways.push({ key: `credit-${c.hub.slug}`, title: c === pub ? t("samePublisher") : t("samePhotographer"), photos: other, href: `/photographe/${c.hub.slug}` });
    }
  }
  if (trades[0]?.hub) {
    const other = onePer(others(trades[0].hub.photos, (p) => p.city !== photo.city), (p) => p.city);
    if (other.length) {
      sideways.push({ key: "trade", title: t("sameTradeOtherCities", { trade: trades[0].name }), photos: other, href: `/metier/${trades[0].slug}` });
    }
  }
  // The street group only when no place page of the same name already gives that row.
  const placeName = places[0] ? placeRef(places[0], L).name.toLowerCase() : null;
  if (street?.hub && placeName !== street.name.toLowerCase()) {
    const other = onePer(others(street.hub.photos, (p) => decadeOf(p) !== decade), (p) => decadeOf(p));
    if (other.length) sideways.push({ key: "street", title: t("sameStreet", { street: street.name }), photos: other, href: `/rue/${street.hub.slug}` });
  }
  if (coll?.hub) {
    const other = others(coll.hub.photos).slice(0, 4);
    if (other.length) sideways.push({ key: "collection", title: t("sameCollection"), photos: other, href: `/collection/${coll.hub.slug}` });
  }
  const personnageLinks = [
    ...people.map((x) => ({ name: x.name, slug: personnageOf("personne", x.slug) })),
    ...trades.map((x) => ({ name: x.name, slug: personnageOf("metier", x.slug) })),
  ].filter((x): x is { name: string; slug: string } => !!x.slug)
    .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i);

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
    ...(phot ? { creator: { "@type": "Person", name: phot.name } } : {}),
    ...(pub ? { publisher: { "@type": "Organization", name: pub.name } } : {}),
    ...(people.length || trades.length
      ? {
          about: [
            ...people.map((x) => ({ "@type": "Person", name: x.name })),
            ...trades.map((x) => ({ "@type": "Occupation", name: x.name })),
          ],
        }
      : {}),
    ...(coll?.hub ? { isPartOf: [{ "@type": "WebSite", name: "MAPMA", url: "https://mapma.org/" }, { "@type": "CreativeWorkSeries", name: coll.name, url: absoluteUrl(L, `/collection/${coll.hub.slug}`) }] } : {}),
  };
  if (!("isPartOf" in ld)) Object.assign(ld, { isPartOf: { "@type": "WebSite", name: "MAPMA", url: "https://mapma.org/" } });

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
                              <Link href={place ? `/place/${place.slug}` : idx.topicSameAs.get(s) ?? `/topic/${s}`} className="underline-offset-2 hover:underline">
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
                {trades.length > 0 && (
                  <>
                    <dt className="text-sepia-600">{t("trade")}</dt>
                    <dd className="text-ink">
                      {trades.map((x, i) => (
                        <span key={x.slug}>
                          {i > 0 && " · "}
                          {x.hub ? (
                            <Link href={`/metier/${x.slug}`} className="underline-offset-2 hover:underline">{x.name}</Link>
                          ) : (
                            x.name
                          )}
                        </span>
                      ))}
                    </dd>
                  </>
                )}
                {people.length > 0 && (
                  <>
                    <dt className="text-sepia-600">{t("person")}</dt>
                    <dd className="text-ink">
                      {people.map((x, i) => (
                        <span key={x.slug}>
                          {i > 0 && " · "}
                          {x.hub ? (
                            <Link href={`/personne/${x.slug}`} className="underline-offset-2 hover:underline">{x.name}</Link>
                          ) : (
                            x.name
                          )}
                        </span>
                      ))}
                    </dd>
                  </>
                )}
                {[
                  { c: phot, label: t("photographer") },
                  { c: pub, label: t("publisher") },
                  { c: coll, label: t("collection") },
                ].map(({ c, label }) =>
                  c ? (
                    <FacetRow key={label} label={label}>
                      {c.hub ? (
                        <Link
                          href={`${c === coll ? "/collection/" : "/photographe/"}${c.hub.slug}`}
                          className="underline-offset-2 hover:underline"
                        >
                          {c.name}
                        </Link>
                      ) : (
                        c.name
                      )}
                    </FacetRow>
                  ) : null,
                )}
                {street && (
                  <FacetRow label={t("street")}>
                    {street.hub ? (
                      <Link href={`/rue/${street.hub.slug}`} className="underline-offset-2 hover:underline">
                        {street.name}
                      </Link>
                    ) : (
                      street.name
                    )}
                    {street.old && street.old !== street.name ? <span className="text-ink/60"> ({t("streetOld", { old: street.old })})</span> : null}
                  </FacetRow>
                )}
                {(typeHub || formatHub) && (
                  <FacetRow label={t("kind")}>
                    {typeHub && (
                      <Link href={`/type/${typeHub.slug}`} className="underline-offset-2 hover:underline">
                        {th(`type_${typeHub.slug}`)}
                      </Link>
                    )}
                    {typeHub && formatHub && " · "}
                    {formatHub && (
                      <Link href={`/format/${formatHub.slug}`} className="underline-offset-2 hover:underline">
                        {th(`format_${formatHub.slug}`)}
                      </Link>
                    )}
                  </FacetRow>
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

        {(sideways.length > 0 || personnageLinks.length > 0) && (
          <section className="mt-12 grid gap-10">
            {personnageLinks.length > 0 && (
              <p className="text-sm">
                {personnageLinks.map((x, i) => (
                  <span key={x.slug}>
                    {i > 0 && " · "}
                    <Link
                      href={`/personnages/${x.slug}`}
                      className="inline-block py-1.5 text-ink underline decoration-sepia-300 underline-offset-4 hover:decoration-ink"
                    >
                      {t("personnagePage", { name: x.name })}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {sideways.map((g) => (
              <div key={g.key}>
                <h2 className="font-display text-xl text-ink">
                  <Link href={g.href} className="hover:underline">
                    {g.title}
                  </Link>
                </h2>
                <div className="mt-3">
                  <PhotoGrid photos={g.photos} />
                </div>
              </div>
            ))}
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

function FacetRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sepia-600">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </>
  );
}
