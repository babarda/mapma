"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { Link } from "@/i18n/navigation";
import type { MapBuilding } from "@/lib/artDeco";

export const thumb = (b: MapBuilding) => `/art-deco/map/t/${b.k}.webp`;
export const render = (b: MapBuilding) => `/art-deco/map/c/${b.k}.webp`;
export const LISTED = "Inscrit au patrimoine national";

/** The chosen building, kept in the address (#assayag) so a view can be shared. */
export function useChoice(items: MapBuilding[], first: string | null = null) {
  const [k, setK] = useState<string | null>(first);
  const by = useMemo(() => new Map(items.map((i) => [i.k, i])), [items]);
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (by.has(h)) setK(h);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [by]);
  const pick = (v: string | null) => {
    setK(v);
    window.history.replaceState(window.history.state, "", v ? `#${v}` : window.location.pathname + window.location.search);
  };
  return { k, pick, by, b: k ? by.get(k) ?? null : null };
}

const metres = (a: MapBuilding, b: MapBuilding) => Math.round(Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) / 10) * 10;

/** One building: photo, facts, neighbours. */
export function Sheet({
  b,
  items,
  onPick,
  top,
}: {
  b: MapBuilding;
  items: MapBuilding[];
  onPick: (k: string | null) => void;
  /** Replaces the photo (before and after slider). */
  top?: React.ReactNode;
}) {
  const t = useTranslations("ArtMap");
  const near = useMemo(
    () =>
      items
        .filter((x) => x.k !== b.k)
        .map((x) => ({ x, m: metres(x, b) }))
        .sort((p, q) => p.m - q.m)
        .slice(0, 4),
    [b, items],
  );
  const at = items.indexOf(b);
  const prev = items[(at + items.length - 1) % items.length];
  const next = items[(at + 1) % items.length];
  const dated = b.facts.some(([l]) => /^(Dates?|Chantier|Ouverture)$/.test(l));
  const rows: [string, string][] = [];
  if (b.architect) rows.push([b.architects.length > 1 ? "Architectes" : "Architecte", b.architect]);
  if (b.date && !dated) rows.push(["Date", b.date]);
  rows.push(...b.facts);
  return (
    <article className="am-sheet" key={b.k}>
      <button type="button" className="am-x" onClick={() => onPick(null)}>
        {t("back")}
      </button>
      {top ?? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="am-photo" src={b.photo || render(b)} alt={b.photo ? b.photoAlt : `${b.name}, maquette`} />
      )}
      <div className="am-sheet-in" lang="fr" dir="ltr">
        <h2>{b.name}</h2>
        {b.address && <p className="am-ad">{b.address}</p>}
        {b.listed && <p className="am-li">{LISTED}</p>}
        {b.text && <p className="am-tx">{b.text}</p>}
        {rows.length > 0 && (
          <dl>
            {rows.map(([l, v]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {b.pictures.length > 0 && b.slug && (
          <Link href={`/art-deco/${b.slug}`} className="am-pics" tabIndex={-1} aria-hidden>
            {b.pictures.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={p} alt="" loading="lazy" />
            ))}
          </Link>
        )}
        {b.slug && (
          <Link href={`/art-deco/${b.slug}`} className="am-go" lang={undefined}>
            {t("open")}
          </Link>
        )}
        <h3>{t("near")}</h3>
        <ul className="am-near">
          {near.map(({ x, m }) => (
            <li key={x.k}>
              <button type="button" onClick={() => onPick(x.k)}>
                <span>{x.name}</span>
                <span>{m} m</span>
              </button>
            </li>
          ))}
        </ul>
        {b.credits.length > 0 && (
          <p className="am-cr">
            {"Photos : "}
            {b.credits.map((c, i) => (
              <span key={c.who}>
                {i > 0 && ", "}
                <a href={c.url}>{c.who}</a> (<a href={c.licenceUrl}>{c.licence}</a>)
              </span>
            ))}
          </p>
        )}
        <div className="am-pn">
          <button type="button" onClick={() => onPick(prev.k)}>
            ← {prev.short}
          </button>
          <button type="button" onClick={() => onPick(next.k)}>
            {next.short} →
          </button>
        </div>
      </div>
    </article>
  );
}

/** A line of the list, with its small picture. */
export function Row({ b, onPick, note }: { b: MapBuilding; onPick: (k: string) => void; note?: string }) {
  return (
    <li>
      <button type="button" className="am-row" onClick={() => onPick(b.k)} lang="fr" dir="ltr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb(b)} alt="" width={56} height={56} loading="lazy" />
        <span>
          <b>{b.short}</b>
          <span>{note ?? [b.architect, b.date].filter(Boolean).join(", ")}</span>
          {b.listed && <span className="am-li">Patrimoine national</span>}
        </span>
      </button>
    </li>
  );
}

/** Brings the sheet into view on a phone, where it sits under the map. */
export function useScrollToSheet(k: string | null, ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = 0;
  }, [k, ref]);
}

export const Osm = () => (
  <a href="https://www.openstreetmap.org/copyright" lang="fr">
    Fond © contributeurs OpenStreetMap
  </a>
);

export function Loading({ progress, failed }: { progress: number; failed: boolean }) {
  const t = useTranslations("ArtMap");
  return (
    <p className="am-wait" role="status">
      {failed ? t("no3d") : `${t("loading")} ${Math.round(progress * 100)} %`}
    </p>
  );
}
