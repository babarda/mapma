"use client";

// Personnages portrait wall: filters by category, era and image type, name search, one card per person.
// Author: Badr Abardazzou, 2026-12-30.

import { useMemo, useState } from "react";

import { Link } from "@/i18n/navigation";

export interface WallCard {
  slug: string;
  name: string;
  nameAr?: string;
  category: string;
  span: string;
  era: number;
  /** Cover portrait; absent when no portrait of the person is known (name tile). */
  img?: string;
  w?: number;
  h?: number;
  pos?: string;
  kinds: string[];
  n: number;
}
export interface WallLabels {
  all: string;
  category: string;
  era: string;
  image: string;
  search: string;
  photos: string;
  photo1: string;
  none: string;
  cats: Record<string, string>;
  eras: { key: string; from: number; to: number; label: string }[];
  kinds: Record<string, string>;
}

export default function Wall({ cards, labels }: { cards: WallCard[]; labels: WallLabels }) {
  const [cat, setCat] = useState("");
  const [era, setEra] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const e = labels.eras.find((x) => x.key === era);
    const s = q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return cards.filter(
      (c) =>
        (!cat || c.category === cat) &&
        (!e || (c.era >= e.from && c.era <= e.to)) &&
        (!kind || c.kinds.includes(kind)) &&
        (!s ||
          c.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(s) ||
          (c.nameAr || "").includes(q.trim())),
    );
  }, [cards, cat, era, kind, q, labels.eras]);
  const groups = Object.keys(labels.cats)
    .map((k) => ({ k, items: shown.filter((c) => c.category === k) }))
    .filter((g) => g.items.length);
  const Opt = ({ v, cur, set, children }: { v: string; cur: string; set: (x: string) => void; children: React.ReactNode }) => (
    <button type="button" onClick={() => set(v)} aria-pressed={cur === v} className={`pw-opt${cur === v ? " on" : ""}`}>
      {children}
    </button>
  );
  return (
    <div className="pw">
      <aside className="pw-filters">
        <input
          className="pw-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={labels.search}
          aria-label={labels.search}
        />
        <h2>{labels.category}</h2>
        <Opt v="" cur={cat} set={setCat}>{labels.all}</Opt>
        {Object.entries(labels.cats).map(([k, v]) => (
          <Opt key={k} v={k} cur={cat} set={setCat}>{v}</Opt>
        ))}
        <h2>{labels.era}</h2>
        <Opt v="" cur={era} set={setEra}>{labels.all}</Opt>
        {labels.eras.map((e) => (
          <Opt key={e.key} v={e.key} cur={era} set={setEra}>{e.label}</Opt>
        ))}
        <h2>{labels.image}</h2>
        <Opt v="" cur={kind} set={setKind}>{labels.all}</Opt>
        {Object.entries(labels.kinds).map(([k, v]) => (
          <Opt key={k} v={k} cur={kind} set={setKind}>{v}</Opt>
        ))}
      </aside>
      <div className="pw-groups">
        {groups.length === 0 && <p className="pw-none">{labels.none}</p>}
        {groups.map((g) => (
          <section key={g.k}>
            <h2 className="pw-gh">{labels.cats[g.k]}</h2>
            <ul className="pw-grid">
              {g.items.map((c) => (
                <li key={c.slug}>
                  <Link href={`/personnages/${c.slug}`} className="pw-card">
                    {c.img ? (
                      <span className="pw-pt">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.img} alt={c.name} width={c.w} height={c.h} loading="lazy" style={c.pos ? { objectPosition: c.pos } : undefined} />
                      </span>
                    ) : (
                      <span className="pw-pt pw-blank" aria-hidden="true">
                        {c.nameAr ? <span lang="ar" dir="rtl">{c.nameAr}</span> : <span>{c.name}</span>}
                      </span>
                    )}
                    <b>{c.name}</b>
                    {c.nameAr && <span className="pw-ar" lang="ar" dir="rtl">{c.nameAr}</span>}
                    <span className="pw-span">{c.span}</span>
                    <span className="pw-n">{c.n === 1 ? labels.photo1 : labels.photos.replace("{n}", String(c.n))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
