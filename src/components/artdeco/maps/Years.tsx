"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { MapBuilding, MapData } from "@/lib/artDeco";
import type { EngineLabel, View } from "../map3d/engine";
import { fit, useEngine } from "../map3d/useEngine";
import { CITY, Places, placeLabels } from "./places";
import { Loading, Osm, Row, Sheet, useChoice, useScrollToSheet } from "./shared";

const A = 1915;
const Z = 1955;
const FILM = 34000;
const HOME: View = { x: -45, y: 62, az: 188, el: 42, dist: 1480 };
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Share of the building that stands at time t (1935.5 = summer 1935). */
const builtAt = (b: MapBuilding, t: number) => Math.min(1, Math.max(0, (t - (b.s ?? b.e!)) / (b.e! + 1 - (b.s ?? b.e!))));
/** One letter per building: a = not yet, b = building site, c = standing. */
const statusAt = (l: MapBuilding[], t: number) => l.map((i) => (builtAt(i, t) >= 1 ? "c" : builtAt(i, t) > 0 ? "b" : "a")).join("");
const yearAt = (t: number) => Math.min(Z, Math.max(A, Math.ceil(t - 1e-6) - 1));
const pct = (t: number) => `${((Math.min(Z, Math.max(A, t - 1)) - A) / (Z - A)) * 100}%`;

/** The same corner in 1935 and in 2024, with a line to slide. */
function BeforeAfter() {
  const t = useTranslations("ArtMap");
  const [p, setP] = useState(50);
  return (
    <div className="am-ab">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/art-deco/glaoui_auj.jpg" alt={t("glaouiIn", { year: "2024" })} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/art-deco/glaoui_1935.jpg" alt={t("glaouiIn", { year: "1935" })} style={{ clipPath: `inset(0 ${100 - p}% 0 0)` }} />
      <b style={{ left: 12, opacity: p < 22 ? 0 : 1 }}>1935</b>
      <b style={{ right: 12, opacity: p > 78 ? 0 : 1 }}>2024</b>
      <i style={{ left: `${p}%` }} />
      <u style={{ left: `${p}%` }} aria-hidden>
        ↔
      </u>
      <input type="range" min={0} max={100} value={p} onChange={(e) => setP(+e.target.value)} aria-label={t("compare")} />
    </div>
  );
}

export default function Years({ data }: { data: MapData }) {
  const t = useTranslations("ArtMap");
  const { items, streets } = data;
  const dated = useMemo(() => items.filter((i) => i.e).sort((p, q) => p.e! - q.e! || p.n - q.n), [items]);
  const { k, pick, b, by } = useChoice(items);
  const [year, setYear] = useState(1935);
  const [status, setStatus] = useState(() => statusAt(dated, 1936));
  const [playing, setPlaying] = useState(false);
  const time = useRef(1936);
  const anim = useRef(0);
  const glide = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stems = useRef<SVGPathElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const side = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const choose = (v: string | null) => {
    if (playing) stop();
    const i = v ? by.get(v) : null;
    if (i?.e && i.e > yearAt(time.current)) goTo(i.e);
    pick(v);
  };
  const { engine, failed, progress } = useEngine({ canvas, stems, items, night: true, view: CITY, onPick: choose });
  useScrollToSheet(k, side);

  /** Shows the town at one moment. React only hears about a new year or a new state. */
  const show = useCallback(
    (v: number) => {
      time.current = v;
      if (engine)
        for (const i of dated) {
          const built = builtAt(i, v);
          engine.stage(i.k, { built, lit: built >= 1 ? 1 : built > 0 ? 0.12 : 0 });
        }
      track.current?.style.setProperty("--p", pct(v));
      setYear(yearAt(v));
      setStatus(statusAt(dated, v));
    },
    [engine, dated],
  );
  const stop = () => {
    cancelAnimationFrame(anim.current);
    clearTimeout(glide.current);
    setPlaying(false);
  };
  const run = (to: number, ms: number, linear = false, end?: () => void) => {
    cancelAnimationFrame(anim.current);
    const from = time.current;
    const t0 = performance.now();
    const step = (now: number) => {
      const q = Math.min(1, Math.max(0, (now - t0) / ms));
      show(from + (to - from) * (linear ? q : 1 - (1 - q) ** 3));
      if (q < 1) anim.current = requestAnimationFrame(step);
      else end?.();
    };
    anim.current = requestAnimationFrame(step);
  };
  const goTo = (y: number) => {
    clearTimeout(glide.current);
    setPlaying(false);
    run(y + 1, 700);
  };
  const play = () => {
    if (playing) return stop();
    pick(null);
    if (time.current > Z) show(A);
    const from = time.current >= Z - 1 ? A : time.current === 1936 ? A : time.current;
    show(from);
    setPlaying(true);
    const ms = (FILM * (Z + 1 - from)) / (Z + 1 - A);
    const round = (left: number) => engine?.flyTo({ x: 60, y: 60, az: 152, el: 34, dist: engine.view().dist < 900 ? 1250 : engine.view().dist * 0.86 }, Math.max(5200, left));
    clearTimeout(glide.current);
    // from the whole city the film first comes down to the quarter
    if (engine && engine.view().dist > 1700) {
      engine.flyTo(HOME, 2600);
      glide.current = window.setTimeout(() => round(ms - 2700), 2700);
    } else round(ms);
    run(Z + 1, ms, true, () => setPlaying(false));
  };
  useEffect(
    () => () => {
      cancelAnimationFrame(anim.current);
      clearTimeout(glide.current);
    },
    [],
  );

  useEffect(() => {
    if (!engine) return;
    engine.focus(new Set(dated.map((i) => i.k)));
    for (const i of items) if (!i.e) engine.stage(i.k, { built: 1, lit: 0 });
    show(time.current);
  }, [engine, dated, items, show]);

  const state = useMemo(() => new Map(dated.map((i, n) => [i.k, status[n]])), [dated, status]);
  useIso(() => {
    if (!engine) return;
    const put = () => {
      const list: EngineLabel[] = [];
      for (const i of dated) {
        const el = els.current.get(i.k);
        if (!el) continue;
        if (state.get(i.k) === "a") {
          el.style.visibility = "hidden";
          continue;
        }
        list.push({ id: i.k, el, at: [i.tip[0], i.tip[1], i.top + 1], prio: i.k === k ? 99 : i.slug ? 20 : i.listed ? 12 : 10, stem: true, near: 2900 });
      }
      streets.forEach((s, n) => {
        const el = els.current.get(`st${n}`);
        if (el) list.push({ id: `st${n}`, el, at: [s.a[0], s.a[1], 1], to: [s.b[0], s.b[1], 1], prio: 1, near: 2900 });
      });
      engine.setLabels([...list, ...placeLabels(els.current)]);
    };
    put();
    window.addEventListener("resize", put);
    return () => window.removeEventListener("resize", put);
  }, [engine, dated, streets, state, k]);

  useEffect(() => {
    if (!engine) return;
    engine.select(k);
    const i = k ? by.get(k) : null;
    if (!i) return;
    engine.flyTo({ x: i.c[0], y: i.c[1], z: i.top * 0.5, az: i.az, el: i.el ?? 34, dist: fit(i) * 2 }, engine.view().dist > 2100 ? 2600 : 1700);
  }, [engine, k, by]);

  const zoom = (f: number) => engine?.flyTo({ ...engine.view(), dist: Math.min(engine.max(), Math.max(75, engine.view().dist * f)) }, 380);
  const done = [...status].filter((c) => c === "c").length;
  const work = [...status].filter((c) => c === "b").length;
  const now = dated.filter((i) => i.e === year && !i.about && state.get(i.k) === "c");
  const site = dated.filter((i) => state.get(i.k) === "b");
  const stack = new Map<number, number>();

  return (
    <div className="am years" dir="ltr" data-ready={engine ? "" : undefined}>
      <div className="am-map">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!engine && <img className="am-poster" src="/art-deco/map/temps-ville.webp?v=3" alt={t("yearsAlt")} />}
        <canvas ref={canvas} className={engine ? "am-cv on" : "am-cv"} aria-label={t("yearsAlt")} />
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
          {dated.map((i) => (
            <button
              key={i.k}
              type="button"
              tabIndex={-1}
              className={`am-lb${state.get(i.k) === "b" ? " work" : ""}${i.k === k ? " on" : ""}`}
              ref={(e) => void (e ? els.current.set(i.k, e) : els.current.delete(i.k))}
              onClick={() => choose(i.k)}
              onPointerEnter={() => engine?.hover(i.k)}
              onPointerLeave={() => engine?.hover(null)}
            >
              <b className={i.listed ? "l" : undefined}>{i.short}</b>
              {state.get(i.k) === "b" ? t("works") : i.about ? i.date : i.e}
            </button>
          ))}
        </div>
        <div className="am-year" data-keep>
          <h1>{t("yearsH1")}</h1>
          <strong>{year}</strong>
          <p dir="auto">{t("yearLine", { done, work })}</p>
        </div>
        {!engine && <Loading progress={progress} failed={failed} />}
        {engine && (
          <div className="am-tools" data-keep>
            <button type="button" onClick={() => zoom(0.62)} aria-label={t("zoomIn")}>
              +
            </button>
            <button type="button" onClick={() => zoom(1.6)} aria-label={t("zoomOut")}>
              −
            </button>
            <button type="button" onClick={() => engine.flyTo({ ...engine.view(), az: engine.view().az + 45 }, 900)} aria-label={t("turn")}>
              ↻
            </button>
            <button
              type="button"
              onClick={() => {
                choose(null);
                engine.flyTo(HOME, 1400);
              }}
            >
              {t("whole")}
            </button>
            <button
              type="button"
              onClick={() => {
                choose(null);
                engine.flyTo({ ...CITY, dist: Math.min(CITY.dist, engine.max()) }, 2200);
              }}
            >
              {t("city")}
            </button>
          </div>
        )}
        <p className="am-credit" data-keep>
          <span dir="auto">{t("yearsNote")}</span>
          <br />
          <Osm />
        </p>
      </div>
      <div className="am-time">
        <div className="am-time-h">
          <button type="button" className="am-play" onClick={play}>
            <svg viewBox="0 0 12 12" aria-hidden>
              <path d={playing ? "M1 0h4v12H1zM7 0h4v12H7z" : "M1 0l11 6L1 12z"} />
            </svg>
            <span dir="auto">{playing ? t("pause") : t("play")}</span>
          </button>
          <span dir="auto">{t("squares")}</span>
        </div>
        <div className="am-track" ref={track} style={{ "--p": pct(1936) } as React.CSSProperties}>
          <input
            type="range"
            min={A}
            max={Z}
            step={1}
            value={year}
            aria-label={t("year")}
            onChange={(e) => {
              goTo(+e.target.value);
            }}
          />
          {dated.map((i) => {
            const n = stack.get(i.e!) ?? 0;
            stack.set(i.e!, n + 1);
            const s = state.get(i.k);
            return (
              <button
                key={i.k}
                type="button"
                className={`am-sq${s === "c" ? " in" : s === "b" ? " half" : ""}${i.k === k ? " on" : ""}`}
                style={{ left: `${((i.e! - A) / (Z - A)) * 100}%`, top: 44 - n * 19 }}
                title={`${i.short}, ${i.about ? i.date : i.e}`}
                aria-label={`${i.short}, ${i.about ? i.date : i.e}`}
                onClick={() => choose(i.k)}
              />
            );
          })}
          <span className="am-knob" />
          {[1915, 1920, 1925, 1930, 1935, 1940, 1945, 1950, 1955].map((y) => (
            <span key={y} className={`am-tk${y % 10 ? " odd" : ""}`} style={{ left: `${((y - A) / (Z - A)) * 100}%` }}>
              {y}
            </span>
          ))}
        </div>
      </div>
      <aside className="am-side" ref={side}>
        {b ? (
          <Sheet b={b} items={items} onPick={choose} top={b.k === "glaoui" ? <BeforeAfter /> : undefined} />
        ) : (
          <div className="am-list" dir="auto">
            <h2>{year}</h2>
            {now.length > 0 && (
              <>
                <h3>{t("finished")}</h3>
                <ul>
                  {now.map((i) => (
                    <Row key={i.k} b={i} onPick={choose} />
                  ))}
                </ul>
              </>
            )}
            {site.length > 0 && (
              <>
                <h3>{t("onSite")}</h3>
                <ul>
                  {site.map((i) => (
                    <Row key={i.k} b={i} onPick={choose} />
                  ))}
                </ul>
              </>
            )}
            {!now.length && !site.length && <p className="am-lead">{t("quiet")}</p>}
            <p className="am-out">{t("yearsKey")}</p>
          </div>
        )}
      </aside>
    </div>
  );
}
