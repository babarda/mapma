"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import type { MapData } from "@/lib/artDeco";
import type { EngineLabel, View } from "../map3d/engine";
import { fit, useEngine } from "../map3d/useEngine";
import { CITY, Places, placeLabels } from "./places";
import { Loading, Osm, Row, Sheet, thumb, useChoice, useDir, useScrollToSheet } from "./shared";

const HOME: View = { x: 175, y: 190, az: 192, el: 35, dist: 1080 };
type Mode = "all" | "page" | "listed" | "architect" | "year";

export default function Volumes({ data }: { data: MapData }) {
  const t = useTranslations("ArtMap");
  const dir = useDir();
  const { items, streets } = data;
  const { k, pick, b, by } = useChoice(items);
  const [mode, setMode] = useState<Mode>("all");
  const [group, setGroup] = useState<string | null>(null);
  const [away, setAway] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const stems = useRef<SVGPathElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const side = useRef<HTMLElement>(null);
  const { engine, failed, progress } = useEngine({ canvas, stems, items, view: CITY, onPick: pick, onAway: setAway });
  useScrollToSheet(k, side);

  // lists of the panel: one, or one per architect or decade
  const groups = useMemo(() => {
    const m = new Map<string, typeof items>();
    const put = (g: string, i: (typeof items)[number]) => m.set(g, [...(m.get(g) ?? []), i]);
    if (mode === "architect") {
      items.forEach((i) => i.architects.forEach((a) => put(a, i)));
      return [...m].sort((p, q) => q[1].length - p[1].length || p[0].localeCompare(q[0], "fr"));
    }
    if (mode === "year") {
      items
        .filter((i) => i.e)
        .sort((p, q) => p.e! - q.e!)
        .forEach((i) => put(`${Math.floor(i.e! / 10) * 10}-${Math.floor(i.e! / 10) * 10 + 9}`, i));
      return [...m];
    }
    return [["", items.filter((i) => (mode === "page" ? i.slug : mode === "listed" ? i.listed : true))] as [string, typeof items]];
  }, [items, mode]);
  const shown = useMemo(
    () => (mode === "all" ? null : new Set(groups.filter(([g]) => !group || g === group).flatMap(([, l]) => l.map((i) => i.k)))),
    [groups, group, mode],
  );

  useEffect(() => engine?.focus(shown), [engine, shown]);

  useEffect(() => {
    if (!engine) return;
    const put = () => {
      els.current.forEach((el) => (el.style.visibility = "hidden"));
      const list: EngineLabel[] = [];
      for (const i of items) {
        const el = els.current.get(i.k);
        if (!el || (shown && !shown.has(i.k) && i.k !== k)) continue;
        const mine = i.k === k;
        list.push({
          id: i.k,
          el,
          at: [i.tip[0], i.tip[1], i.top + 1],
          prio: mine ? 99 : i.slug ? 20 : 10,
          stem: true,
          far: !!i.slug || mine,
          near: mine ? undefined : i.slug || shown ? 2500 : 640,
        });
      }
      streets.forEach((s, n) => {
        const el = els.current.get(`st${n}`);
        if (el) list.push({ id: `st${n}`, el, at: [s.a[0], s.a[1], 1], to: [s.b[0], s.b[1], 1], prio: 1, near: 2500 });
      });
      engine.setLabels([...list, ...placeLabels(els.current)]);
    };
    put();
    let w = window.innerWidth;
    const again = () => {
      if (window.innerWidth !== w) {
        w = window.innerWidth;
        put();
      }
    };
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [engine, items, streets, shown, k]);

  useEffect(() => {
    if (!engine) return;
    engine.select(k);
    const i = k ? by.get(k) : null;
    if (i) engine.flyTo({ x: i.c[0], y: i.c[1], z: i.top * 0.5, az: i.az, el: 34, dist: fit(i) * 1.5 }, engine.view().dist > 2100 ? 2600 : 1700);
  }, [engine, k, by]);

  const zoom = (f: number) => engine?.flyTo({ ...engine.view(), dist: Math.min(engine.max(), Math.max(75, engine.view().dist * f)) }, 380);
  const turn = (v: Partial<View>) => engine?.flyTo({ ...engine.view(), ...v }, 900);
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => {
        setMode(m);
        setGroup(null);
        pick(null);
        engine?.flyTo(m === "all" ? HOME : { x: 0, y: 30, az: 190, el: 46, dist: 1650 }, 1400);
      }}
    >
      {label}
    </button>
  );
  const chips = away ? away.split(",").map((a) => a.split(":")) : [];

  return (
    <div className="am" dir="ltr" data-ready={engine ? "" : undefined}>
      <div className="am-map">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!engine && <img className="am-poster" src="/art-deco/map/carte-ville.webp?v=2" alt={t("volumesAlt")} />}
        <canvas ref={canvas} className={engine ? "am-cv on" : "am-cv"} aria-label={t("volumesAlt")} />
        <svg className="am-stems" aria-hidden>
          <path ref={stems} />
        </svg>
        <div className="am-labels">
          {streets.map((s, n) => (
            <span key={n} className="am-st" ref={(e) => void (e ? els.current.set(`st${n}`, e) : els.current.delete(`st${n}`))}>
              {s.n}
            </span>
          ))}
          <Places els={els} onQuarter={() => engine?.flyTo(HOME, 1800)} />
          {items.map((i) => (
            <button
              key={i.k}
              type="button"
              tabIndex={-1}
              className={`${i.slug ? "am-lb am-card" : "am-lb"}${i.k === k ? " on" : ""}`}
              ref={(e) => void (e ? els.current.set(i.k, e) : els.current.delete(i.k))}
              onClick={() => pick(i.k)}
              onPointerEnter={() => engine?.hover(i.k)}
              onPointerLeave={() => engine?.hover(null)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.slug && <img src={thumb(i)} alt="" width={58} height={58} />}
              <span dir={dir}>
                <b>{i.short}</b>
                {i.slug && (
                  <>
                    <span>{i.signed}</span>
                    <span>{i.date}</span>
                    {i.listed && <span className="am-li">{t("listed")}</span>}
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
        <div className="am-head">
          <h1 data-keep>{t("volumesH1")}</h1>
          <div className="am-tabs" data-keep role="group" aria-label={t("filters")}>
            {tab("all", `${t("all")}, ${items.length}`)}
            {tab("page", `${t("withPage")}, ${items.filter((i) => i.slug).length}`)}
            {tab("listed", `${t("listed")}, ${items.filter((i) => i.listed).length}`)}
            {tab("architect", t("byArchitect"))}
            {tab("year", t("byYear"))}
          </div>
        </div>
        {!engine && <Loading progress={progress} failed={failed} />}
        {engine && (
          <>
            {chips.length > 0 && !k && (
              <div className="am-away" data-keep>
                {chips.slice(0, 4).map(([id, arrow]) => (
                  <button key={id} type="button" onClick={() => pick(id)}>
                    {arrow} {by.get(id)?.short}
                  </button>
                ))}
              </div>
            )}
            <div className="am-tools" data-keep>
              <button type="button" onClick={() => zoom(0.62)} aria-label={t("zoomIn")}>
                +
              </button>
              <button type="button" onClick={() => zoom(1.6)} aria-label={t("zoomOut")}>
                −
              </button>
              <button type="button" onClick={() => turn({ az: engine.view().az + 45 })} aria-label={t("turn")}>
                ↻
              </button>
              <button type="button" onClick={() => turn({ el: 30 })}>
                3D
              </button>
              <button type="button" onClick={() => turn({ el: 87, az: 180 })}>
                {t("fromAbove")}
              </button>
              <button
                type="button"
                onClick={() => {
                  pick(null);
                  engine.flyTo(HOME, 1400);
                }}
              >
                {t("whole")}
              </button>
              <button
                type="button"
                onClick={() => {
                  pick(null);
                  engine.flyTo({ ...CITY, dist: Math.min(CITY.dist, engine.max()) }, 2200);
                }}
              >
                {t("city")}
              </button>
            </div>
          </>
        )}
        <p className="am-credit" data-keep dir={dir}>
          <span dir="auto">{t("volumesNote")}</span>{" "}
          <Osm />
        </p>
      </div>
      <aside className="am-side" ref={side}>
        {b ? (
          <Sheet b={b} items={items} onPick={pick} />
        ) : (
          <div className="am-list">
            {mode === "all" && (
              <>
                <p className="am-lead" dir="auto">
                  {t("volumesLead", { n: items.length })}
                </p>
                <h3>{t("withPage")}</h3>
                <ul>
                  {items.filter((i) => i.slug).map((i) => (
                    <Row key={i.k} b={i} onPick={pick} />
                  ))}
                </ul>
                <h3>{t("others")}</h3>
                <ul>
                  {items.filter((i) => !i.slug).map((i) => (
                    <Row key={i.k} b={i} onPick={pick} />
                  ))}
                </ul>
              </>
            )}
            {mode !== "all" &&
              groups.map(([g, l]) => (
                <section key={g} className={group && g !== group ? "off" : undefined}>
                  {g && (
                    <h3>
                      <button type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>
                        <span>{g}</span>
                        <span>{l.length}</span>
                      </button>
                    </h3>
                  )}
                  {(!group || g === group) && (
                    <ul>
                      {l.map((i) => (
                        <Row key={i.k} b={i} onPick={pick} note={mode === "architect" ? i.date ?? " " : undefined} />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
          </div>
        )}
      </aside>
    </div>
  );
}
