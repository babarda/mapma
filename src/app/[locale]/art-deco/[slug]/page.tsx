import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import "@/components/artdeco/art-deco.css";
import Zoom from "@/components/artdeco/Zoom";
import { Band } from "@/components/artdeco/dossier";
import { artDecoFonts } from "@/components/artdeco/fonts";
import { Fig, Img, Rich } from "@/components/artdeco/parts";
import PlaceGrid from "@/components/places/PlaceGrid";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import {
  getBuildings,
  getSection,
  imageKey,
  imageUrl,
  plain,
  type Figure,
  type Ref,
  type TextBlock,
} from "@/lib/artDeco";
import { getPlaces, placePhoto } from "@/lib/places";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";

type Props = { params: { locale: string; slug: string } };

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

/** Size of the 3D picture of each building (public/art-deco/3d). */
const MODELS: Record<string, [number, number]> = {
  assayag: [1600, 1066],
  bendahan: [1600, 1066],
  glaoui: [1600, 1066],
  imcama: [1600, 1066],
  "levy-bendayan": [1600, 1066],
  maret: [1200, 1500],
  "moretti-milone": [1200, 1500],
  rialto: [1600, 1066],
  "sacre-coeur": [1200, 1500],
  vox: [1600, 1066],
};

const isFigure = (x: Figure | TextBlock): x is Figure => "img" in x;

function RefLink({ r }: { r: Ref }) {
  return r.u ? (
    <a href={r.u}>
      <Rich>{r.t}</Rich>
    </a>
  ) : (
    <Rich>{r.t}</Rich>
  );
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
  const tm = await getTranslations({ locale, namespace: "ArtMap" });
  // Every photo of the building in the archive, oldest first.
  const place = (await getPlaces()).list.find((h) => h.k === slug);
  const photos = place?.photos ?? [];
  const tb = await getTranslations({ locale, namespace: "Place" });
  const updated = new Date(`${b.updated}T12:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-MA" : locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const path = `/art-deco/${slug}`;

  // Pictures of the story: the first three sit under the opening photo, the rest with the story text.
  const figs = b.rows.flat().filter(isFigure);
  const thumbs = figs.slice(0, 3);
  const storyFigs = figs.slice(3);
  const story = b.rows.flat().filter((x): x is TextBlock => !isFigure(x));
  const wall = (b.images ?? []).filter((m) => m.public);
  const chrono = b.chronology ?? [];
  const people = b.people ?? [];
  const archi = b.architecture ?? [];
  const site = b.site;
  const drawings = b.drawings ?? [];
  const life = b.life ?? [];
  const today = b.today ?? [];
  const memories = b.memories ?? [];
  const bib = b.bibliography;
  const model = MODELS[b.slug];
  // One list at the foot of the page: names of papers, books and sites never appear in the text itself.
  const seen = new Set<string>();
  const refs = [...(bib ? [...bib.presse, ...bib.livres, ...bib.web] : []), ...b.sources].filter((r) => {
    if (seen.has(r.t) || (r.u && seen.has(r.u))) return false;
    seen.add(r.t);
    if (r.u) seen.add(r.u);
    return true;
  });
  const freePhotos = [b.lead, ...figs].filter((f) => f.credit);
  const linked = new Set(freePhotos.map((f) => f.credit!.who));
  const wallCredits = [...new Set(wall.map((m) => m.credit))].filter((c) => ![...linked].some((w) => c.startsWith(w)));
  const years = chrono.map((c) => c.date.match(/\b(1[89]\d\d|20\d\d)\b/)?.[1]).filter(Boolean) as string[];

  const tabs: [string, string, boolean][] = [
    ["recit", t("story"), story.length > 0],
    ["maquette", t("model3d"), !!model],
    ["chronologie", t("chronology"), chrono.length > 0],
    ["acteurs", t("people"), people.length > 0],
    ["architecture", t("architecture"), archi.length > 0],
    ["chantier", t("site"), !!site || drawings.length > 0],
    ["images", t("wall"), wall.length > 0],
    ["vie", t("life"), life.length > 0 || today.length > 0],
    ["temoignages", t("memories"), memories.length > 0],
    ["regarder", t("look"), b.look.length > 0],
    ["documents", t("documents"), b.documents.length > 0],
    ["archives", t("archive"), photos.length > 0],
    ["sources", t("sources"), true],
  ];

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
        <Zoom>
          <article className="ad-in" lang="fr" dir="ltr">
            <header className="ad-bh">
              <h1 className="ad-name">{b.name}</h1>
              <p>
                <b>
                  {b.architect}, {b.years}
                </b>
                {b.address}
                <Link href={`/art-deco/carte#${b.slug}`} className="ad-onmap" lang={locale} dir="auto">
                  {tm("seeOnMap")}
                </Link>
                <span lang={locale} dir="auto" className="ad-upd">
                  {t("updated", { date: updated })}
                </span>
              </p>
            </header>

            <div className={`ad-top${b.identity?.length ? "" : " solo"}`}>
              <div>
                <div className="ad-main">
                  <Fig f={b.lead} eager tall={720} />
                </div>
                {thumbs.length > 0 && (
                  <div className="ad-thumbs">
                    {thumbs.map((f) => (
                      <Fig key={f.img} f={f} />
                    ))}
                  </div>
                )}
                <div className="ad-intro">
                  {b.lead.p.map((p) => (
                    <p key={p}>
                      <Rich>{p}</Rich>
                    </p>
                  ))}
                </div>
                {story.length > 0 && (
                  <div className="ad-story" id="recit">
                    {story.map((x, n) => (
                      <div key={n} className="ad-tx">
                        {x.h && <h3>{x.h}</h3>}
                        {x.p.map((p) => (
                          <p key={p}>
                            <Rich>{p}</Rich>
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {storyFigs.length > 0 && (
                  <div className="ad-grid">
                    {storyFigs.map((f) => (
                      <Fig key={f.img} f={f} />
                    ))}
                  </div>
                )}
              </div>
              {b.identity?.length ? (
                <aside className="ad-card">
                  <h2 lang={locale}>{t("identity")}</h2>
                  <dl>
                    {b.identity.map((r) => (
                      <div key={r.label}>
                        <dt>{r.label}</dt>
                        <dd>
                          <Rich>{r.value}</Rich>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </aside>
              ) : (
                <dl className="ad-facts">
                  {b.facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            {model && (
              <section className="ad-blk ad-3d" id="maquette">
                <h2 lang={locale}>{t("model3d")}</h2>
                <figure>
                  <a href={`/art-deco/3d/${b.slug}.webp`} data-zoom="" data-cap={`${b.name}. ${t("model3dNote")}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/art-deco/3d/${b.slug}.webp`}
                      width={model[0]}
                      height={model[1]}
                      alt={tm("model", { name: b.name })}
                      loading="lazy"
                    />
                  </a>
                  <figcaption lang={locale} dir="auto">
                    {t("model3dNote")}{" "}
                    <Link href={`/art-deco/carte#${b.slug}`}>{tm("seeOnMap")}</Link>
                  </figcaption>
                </figure>
              </section>
            )}

            {chrono.length > 2 && (
              <section className="ad-band">
                <h2 lang={locale}>
                  {t("landmarks")}
                  {years.length > 1 && `, ${years[0]}-${years[years.length - 1]}`}
                </h2>
                <Band rows={chrono} />
              </section>
            )}

            <nav className="ad-tabs" aria-label={t("contents")} lang={locale} dir="auto">
              {tabs
                .filter(([, , on]) => on)
                .map(([id, label]) => (
                  <a key={id} href={`#${id}`}>
                    {label}
                  </a>
                ))}
            </nav>

            {chrono.length > 0 && (
              <section className="ad-blk" id="chronologie">
                <h2 lang={locale}>{t("chronology")}</h2>
                <div className="ad-chrono">
                  {chrono.map((c) => (
                    <div key={c.date + c.text}>
                      <b>{c.date}</b>
                      <p>
                        <Rich>{c.text}</Rich>
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {people.length > 0 && (
              <section className="ad-blk" id="acteurs">
                <h2 lang={locale}>{t("people")}</h2>
                <div className="ad-acts">
                  {people.map((p) => (
                    <div key={p.name + p.role}>
                      <h3>{p.name}</h3>
                      <div className="ad-role">{p.role}</div>
                      <p>
                        <Rich>{p.text}</Rich>
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {archi.length > 0 && (
              <section className="ad-blk" id="architecture">
                <h2 lang={locale}>{t("architecture")}</h2>
                <div className="ad-pts">
                  {archi.map((a) => (
                    <div key={a.title} className="ad-pt">
                      <div>
                        <h3>{a.title}</h3>
                        <p>
                          <Rich>{a.text}</Rich>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(site || drawings.length > 0) && (
              <section className="ad-blk ad-two" id="chantier">
                {site && (site.text.length > 0 || site.figures.length > 0) && (
                  <div>
                    <h2 lang={locale}>{t("site")}</h2>
                    {site.text.map((s) => (
                      <p key={s.p} className="ad-par">
                        <Rich>{s.p}</Rich>
                      </p>
                    ))}
                    {site.figures.length > 0 && (
                      <dl className="ad-figs">
                        {site.figures.map((f) => (
                          <div key={f.label}>
                            <dt>{f.label}</dt>
                            <dd>
                              <Rich>{f.value}</Rich>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}
                {drawings.length > 0 && (
                  <div>
                    <h2 lang={locale}>{t("drawings")}</h2>
                    <ul className="ad-dr">
                      {drawings.map((d) => (
                        <li key={d.title}>
                          <b>
                            <Rich>{d.title}</Rich>
                          </b>
                          <Rich>{d.content}</Rich>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {wall.length > 0 && (
              <section className="ad-blk" id="images">
                <h2 lang={locale}>{t("wall")}</h2>
                <div className="ad-wall">
                  {wall.map((m) => {
                    const k = imageKey(m.file);
                    const cap = `${plain(m.caption)} ${m.credit}.`;
                    return (
                      <figure key={k}>
                        <a href={imageUrl(k)} data-zoom="" data-cap={cap}>
                          <Img name={k} alt={plain(m.caption)} />
                        </a>
                        <figcaption>
                          <Rich>{m.caption}</Rich>
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              </section>
            )}

            {(life.length > 0 || today.length > 0) && (
              <section className="ad-blk ad-two" id="vie">
                {life.length > 0 && (
                  <div>
                    <h2 lang={locale}>{t("life")}</h2>
                    {life.map((l) => (
                      <p key={l.date + l.text} className="ad-par">
                        <b className="ad-date">{l.date}</b> <Rich>{l.text}</Rich>
                      </p>
                    ))}
                  </div>
                )}
                {today.length > 0 && (
                  <div>
                    <h2 lang={locale}>{t("today")}</h2>
                    {today.map((x) => (
                      <p key={x.text} className="ad-par">
                        <Rich>{x.text}</Rich>
                      </p>
                    ))}
                  </div>
                )}
              </section>
            )}

            {memories.length > 0 && (
              <section className="ad-blk" id="temoignages">
                <h2 lang={locale}>{t("memories")}</h2>
                <div className="ad-quotes">
                  {memories.map((m) => (
                    <p key={m}>
                      <Rich>{m}</Rich>
                    </p>
                  ))}
                </div>
              </section>
            )}

            <section className="ad-sec" id="regarder">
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
              <section className="ad-sec" id="documents">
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

            {place && (
              <section className="ad-sec" id="archives">
                <h2 lang={locale}>
                  {t("archive")}, {tb("count", { count: photos.length })}
                </h2>
                <PlaceGrid slug={place.slug} photos={photos.map((p) => placePhoto(p))} className="ad-arch" />
                <p className="ad-more" lang={locale} dir="auto">
                  <Link href={`/place/${place.slug}`}>{tb("openPlace")}</Link>
                </p>
              </section>
            )}

            <div className="ad-more ad-share" lang={locale} dir="auto">
              <p>
                {t("share")} <Link href="/contribute">{t("shareLink")}</Link>
              </p>
            </div>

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

            <section className="ad-refs" id="sources">
              <h2 lang={locale}>{t("sources")}</h2>
              <ul>
                {refs.map((r) => (
                  <li key={r.t}>
                    <RefLink r={r} />
                  </li>
                ))}
              </ul>
              {(freePhotos.length > 0 || wallCredits.length > 0 || !!b.photo_credits?.length) && (
                <>
                  <h2 lang={locale}>{t("photoCredits")}</h2>
                  <ul>
                    {b.photo_credits?.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                    {freePhotos.map((f) => (
                      <li key={f.img}>
                        {plain(f.cap).replace(/\.$/, "")} : <a href={f.credit!.url}>{f.credit!.who}</a>,{" "}
                        <a href={f.credit!.licenceUrl}>{f.credit!.licence}</a>
                      </li>
                    ))}
                    {wallCredits.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </>
              )}
            </section>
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
