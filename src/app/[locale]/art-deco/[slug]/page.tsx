import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import "@/components/artdeco/art-deco.css";
import Zoom from "@/components/artdeco/Zoom";
import { Band, Note } from "@/components/artdeco/dossier";
import { artDecoFonts } from "@/components/artdeco/fonts";
import { Fig, Img, Rich } from "@/components/artdeco/parts";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import {
  archivePhotosOf,
  getBuildings,
  getSection,
  imageKey,
  imageUrl,
  plain,
  type Figure,
  type Ref,
  type TextBlock,
} from "@/lib/artDeco";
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
  const { photos, topic } = await archivePhotosOf(b);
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
  const questions = b.open_questions ?? [];
  const archives = b.archives ?? [];
  const bib = b.bibliography;
  const bibAll = bib ? [...bib.presse, ...bib.livres, ...bib.web] : [];
  const inBib = new Set([...bibAll.map((r) => r.t), ...bibAll.map((r) => r.u).filter(Boolean)]);
  const otherSources = bib ? b.sources.filter((s) => !inBib.has(s.t) && !(s.u && inBib.has(s.u))) : b.sources;
  const inventory = b.images ?? [];
  const years = chrono.map((c) => c.date.match(/\b(1[89]\d\d|20\d\d)\b/)?.[1]).filter(Boolean) as string[];

  const tabs: [string, string, boolean][] = [
    ["recit", t("story"), story.length > 0],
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
    ["recherche", t("bibliography"), true],
    ["inventaire", t("inventory"), inventory.length > 0],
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
        <Zoom labels={{ close: t("close"), prev: t("prevPhoto"), next: t("nextPhoto") }}>
          <article className="ad-in" lang="fr" dir="ltr">
            <header className="ad-bh">
              <h1 className="ad-name">{b.name}</h1>
              <p>
                <b>
                  {b.architect}, {b.years}
                </b>
                {b.address}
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
                          <Note>{r.note}</Note>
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
                        <Note>{c.note}</Note>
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
                      <Note>{p.note}</Note>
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
                        <Note>{a.note}</Note>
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
                        <Note>{s.note}</Note>
                      </p>
                    ))}
                    {site.figures.length > 0 && (
                      <dl className="ad-figs">
                        {site.figures.map((f) => (
                          <div key={f.label}>
                            <dt>{f.label}</dt>
                            <dd>
                              <Rich>{f.value}</Rich>
                              <Note>{f.note}</Note>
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
                    <table className="ad-tbl">
                      <thead>
                        <tr lang={locale}>
                          <th>{t("drawingCol")}</th>
                          <th>{t("whereCol")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {drawings.map((d) => (
                          <tr key={d.title + d.where}>
                            <td>
                              <b>
                                <Rich>{d.title}</Rich>
                              </b>
                              <br />
                              <Rich>{d.content}</Rich>
                            </td>
                            <td className="s">
                              <Rich>{d.where}</Rich>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                          <span className="ad-note">{m.credit}</span>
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
                        <Note>{l.note}</Note>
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
                        <Note>{x.note}</Note>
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

            {photos.length > 0 && (
              <section className="ad-sec" id="archives">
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

            <section className="ad-sec ad-three" id="recherche">
              {questions.length > 0 && (
                <div>
                  <h2 lang={locale}>{t("questions")}</h2>
                  <ol className="ad-list2 ad-qs">
                    {questions.map((q) => (
                      <li key={q}>
                        <Rich>{q}</Rich>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {archives.length > 0 && (
                <div>
                  <h2 lang={locale}>{t("archives")}</h2>
                  <ul className="ad-list2">
                    {archives.map((a) => (
                      <li key={a.holder}>
                        <b>{a.holder}</b>
                        {a.items.map((it) => (
                          <span key={it}>
                            <Rich>{it}</Rich>
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h2 lang={locale}>{bib ? t("bibliography") : t("sources")}</h2>
                {bib &&
                  (
                    [
                      ["press", bib.presse],
                      ["books", bib.livres],
                      ["web", bib.web],
                    ] as const
                  )
                    .filter(([, l]) => l.length > 0)
                    .map(([k, l]) => (
                      <div key={k}>
                        <h4 lang={locale}>{t(k)}</h4>
                        <ul className="ad-src">
                          {l.map((r) => (
                            <li key={r.t}>
                              <RefLink r={r} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                {otherSources.length > 0 && (
                  <div>
                    {bib && <h4 lang={locale}>{t("other")}</h4>}
                    <ul className="ad-src">
                      {otherSources.map((r) => (
                        <li key={r.t}>
                          <RefLink r={r} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            {inventory.length > 0 && (
              <section className="ad-blk" id="inventaire">
                <h2 lang={locale}>{t("inventory")}</h2>
                <p className="ad-note ad-invnote" lang={locale} dir="auto">
                  {t("inventoryNote")}
                </p>
                <div className="ad-scroll">
                  <table className="ad-inv">
                    <thead>
                      <tr lang={locale}>
                        <th className="n">{t("invNo")}</th>
                        <th>{t("invContent")}</th>
                        <th>{t("invDate")}</th>
                        <th>{t("invCredit")}</th>
                        <th>{t("invRights")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventory.map((m, n) => (
                        <tr key={m.file}>
                          <td>{n + 1}</td>
                          <td>
                            <Rich>{m.caption}</Rich>
                          </td>
                          <td>{m.date}</td>
                          <td>{m.credit}</td>
                          <td>{m.rights}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
