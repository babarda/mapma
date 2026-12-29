"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { MapBuilding, MapData } from "@/lib/artDeco";
import { Osm, Row, Sheet, useChoice, useDir, useScrollToSheet } from "./shared";

// The drawing: 1815 x 1441 points, 1.1 point per metre, north up. A point at
// height z is drawn 0.44 z higher (review/art_deco_map_2026-12-27/3d/plan_ink.py).
const W0 = 1815;
const H0 = 1441;
const U = 1.1;
const X = (x: number) => (x + 860) * U;
const Y = (y: number, z = 0) => (620 - y - 0.4 * z) * U;
const MAX = 3.4;
const DASH = ["", "14 7", "0.1 8"];

/** Where the number stands, in pixels from the middle of the building. */
const STRIP = 48;
const OFF: Record<string, [number, number]> = {
  h32: [2, 22], h37: [22, 18], h38: [-6, 26], h17: [6, 26], h34: [-8, -24], h35: [12, -26], h36: [4, -28], h41: [-28, 8],
  h22: [22, 14], bendahan: [-8, -28], h40: [-28, -4], h18: [18, -22], glaoui: [22, -24], h25: [0, 24], h39: [-26, 8],
  assayag: [-22, -26], h16: [0, -34], h12: [-32, 0], h42: [30, -4], h24: [-28, 14], h43: [28, 6], h19: [24, -14],
  h20: [2, -28], h44: [-24, 10], "levy-bendayan": [0, 32], h26: [24, 14], h10: [0, 44], maret: [30, 6], imcama: [-28, 24],
  "sacre-coeur": [30, 28], h28: [24, -14], h45: [-24, 14], h48: [24, 8], h47: [-24, -8], rialto: [-28, 14], h46: [24, 10],
  h15: [-24, -20], vox: [-26, -18], "moretti-milone": [26, 0],
};

function Icon({ kind }: { kind: string }) {
  const g = "#2f5d4c";
  return (
    <svg viewBox="-15 -15 30 30" aria-hidden>
      <circle r="13.5" fill={g} stroke="#fff" strokeWidth="2" />
      <g fill="#fff" transform="scale(.9)">
        {kind === "cinema" && (
          <>
            <rect x="-8" y="-6" width="16" height="12" rx="1.5" />
            <path d="M-3 -3.4L4 0L-3 3.4Z" fill={g} />
          </>
        )}
        {kind === "church" && <path d="M-1.6 -9H1.6V-4.6H6V-1.4H1.6V9H-1.6V-1.4H-6V-4.6H-1.6Z" />}
        {kind === "market" && <path d="M-8 -6H8L9.5 0H-9.5ZM-7 1.5H7V7H-7Z" />}
        {kind === "hotel" && (
          <>
            <path d="M-9 -5V6M-9 3H9V6M9 3V0H-2V3" stroke="#fff" strokeWidth="2.4" fill="none" />
            <circle cx="-5.4" cy="-.6" r="2.2" />
          </>
        )}
        {kind === "post" && (
          <>
            <path d="M-8 -5.5H8V5.5H-8Z" />
            <path d="M-8 -5L0 1.5L8 -5" stroke={g} strokeWidth="1.6" fill="none" />
          </>
        )}
        {kind === "public" && <path d="M-9 -3L0 -8.5L9 -3ZM-7.5 -1.5H-5V5H-7.5ZM-1.2 -1.5H1.2V5H-1.2ZM5 -1.5H7.5V5H5ZM-9 6H9V8H-9Z" />}
      </g>
    </svg>
  );
}

const outline = (b: MapBuilding, z: number) =>
  b.foot
    .map((r) => {
      let d = "";
      for (let i = 0; i < r.length; i += 2) d += `${i ? "L" : "M"}${X(r[i] / 10).toFixed(1)} ${Y(r[i + 1] / 10, z).toFixed(1)}`;
      return `${d}Z`;
    })
    .join("");
const km = (m: number, locale: string) => (m / 1000).toFixed(1).replace(".", locale === "en" ? "." : ",");

type Filter = "all" | "listed" | "cinema" | "hotel" | "near" | "w0" | "w1" | "w2";
interface Pose {
  s: number;
  x: number;
  y: number;
}

export default function Plan({ data }: { data: MapData }) {
  const t = useTranslations("ArtMap");
  const locale = useLocale();
  const dir = useDir();
  const { items, walks, streets } = data;
  const { k, pick, b, by } = useChoice(items);
  const [filter, setFilter] = useState<Filter>("all");
  const [ready, setReady] = useState(false);
  const [fine, setFine] = useState(false);
  const [tip, setTip] = useState<{ k: string; x: number; y: number; below: boolean } | null>(null);
  const [me, setMe] = useState<{ x: number; y: number } | null>(null);
  const [msg, setMsg] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const pan = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const barText = useRef<HTMLElement>(null);
  const side = useRef<HTMLElement>(null);
  /** Metres at the middle of the screen, and scale. */
  const pose = useRef<Pose>({ s: 1, x: 150, y: 60 });
  const fly = useRef(0);
  const moved = useRef(false);
  useScrollToSheet(k, side);

  const apply = useCallback(() => {
    const el = root.current;
    if (!el || !sheet.current) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const p = pose.current;
    p.s = Math.min(MAX, Math.max(w / W0, (h - STRIP) / H0, p.s));
    // the drawing always covers the screen, below the strip of filters
    const clamp = (v: number, half: number, size: number) => Math.min(size - half, Math.max(half, v));
    const cx = clamp(X(p.x), w / 2 / p.s, W0);
    const cy = Math.min(H0 - h / 2 / p.s, Math.max((h / 2 - STRIP) / p.s, Y(p.y)));
    p.x = cx / U - 860;
    p.y = 620 - cy / U;
    el.style.setProperty("--s", p.s.toFixed(4));
    el.style.setProperty("--tx", `${(w / 2 - cx * p.s).toFixed(2)}px`);
    el.style.setProperty("--ty", `${(h / 2 - cy * p.s).toFixed(2)}px`);
    el.dataset.far = p.s < 0.66 ? "1" : "";
    const m = p.s > 1.5 ? 100 : 200;
    if (bar.current && barText.current) {
      bar.current.style.width = `${m * U * p.s}px`;
      barText.current.textContent = `${m} m`;
    }
    if (p.s * window.devicePixelRatio > 1.12) setFine(true);
  }, []);

  const flyTo = useCallback(
    (to: Partial<Pose>, ms = 700) => {
      cancelAnimationFrame(fly.current);
      setTip(null);
      const a = { ...pose.current };
      const z = { ...a, ...to };
      const t0 = performance.now();
      const step = (now: number) => {
        const q = Math.min(1, (now - t0) / ms);
        const e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
        pose.current = { s: Math.exp(Math.log(a.s) + (Math.log(z.s) - Math.log(a.s)) * e), x: a.x + (z.x - a.x) * e, y: a.y + (z.y - a.y) * e };
        apply();
        if (q < 1) fly.current = requestAnimationFrame(step);
      };
      fly.current = requestAnimationFrame(step);
    },
    [apply],
  );
  const start = useCallback((): Pose => {
    const w = root.current?.clientWidth ?? 1000;
    const h = root.current?.clientHeight ?? 700;
    if (w < 700) return { s: 0.86, x: 40, y: 230 };
    const s = Math.min(w / 1480, (h - 110) / 884);
    return { s, x: 112, y: 494 - (h / 2 - 84) / (U * s) };
  }, []);

  /** Zoom that keeps the point under the finger. */
  const zoomAt = useCallback(
    (f: number, px?: number, py?: number) => {
      const el = root.current!;
      const p = pose.current;
      const s = Math.min(MAX, Math.max(el.clientWidth / W0, (el.clientHeight - STRIP) / H0, p.s * f));
      const dx = (px ?? el.clientWidth / 2) - el.clientWidth / 2;
      const dy = (py ?? el.clientHeight / 2) - el.clientHeight / 2;
      return { s, x: p.x + (dx / p.s - dx / s) / U, y: p.y - (dy / p.s - dy / s) / U };
    },
    [],
  );

  useEffect(() => {
    const el = pan.current!;
    pose.current = start();
    apply();
    setReady(true);
    const ro = new ResizeObserver(() => apply());
    ro.observe(el);
    const pts = new Map<number, [number, number]>();
    let drag = false;
    let from = [0, 0];
    const mid = () => {
      const v = [...pts.values()];
      const r = el.getBoundingClientRect();
      const x = v.reduce((a, p) => a + p[0], 0) / v.length - r.left;
      const y = v.reduce((a, p) => a + p[1], 0) / v.length - r.top;
      return { x, y, d: v.length > 1 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0 };
    };
    const down = (e: PointerEvent) => {
      if (e.button > 0) return;
      cancelAnimationFrame(fly.current);
      if (!pts.size) {
        drag = false;
        moved.current = false;
        from = [e.clientX, e.clientY];
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      const a = mid();
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      const c = mid();
      if (!drag) {
        if (pts.size < 2 && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) return;
        drag = moved.current = true;
        el.classList.add("drag");
        setTip(null);
      }
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      if (a.d && c.d) pose.current = zoomAt(c.d / a.d, a.x, a.y);
      const p = pose.current;
      p.x -= (c.x - a.x) / p.s / U;
      p.y += (c.y - a.y) / p.s / U;
      apply();
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (!pts.size) el.classList.remove("drag");
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(fly.current);
      setTip(null);
      const r = el.getBoundingClientRect();
      const d = e.deltaMode ? e.deltaY * 30 : e.deltaY;
      pose.current = zoomAt(Math.exp(-Math.max(-160, Math.min(160, d)) * (e.ctrlKey ? 0.008 : 0.0022)), e.clientX - r.left, e.clientY - r.top);
      apply();
    };
    // the click that ends a drag does not open a building
    const click = (e: MouseEvent) => {
      if (moved.current) {
        e.stopPropagation();
        e.preventDefault();
        moved.current = false;
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("click", click, true);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(fly.current);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("click", click, true);
    };
  }, [apply, start, zoomAt]);

  useEffect(() => {
    if (b) flyTo({ x: b.c[0], y: b.c[1] + b.top * 0.2, s: Math.max(1.5, pose.current.s) }, 900);
  }, [b, flyTo]);

  const near = useMemo(
    () => (me ? items.map((i) => ({ i, m: Math.round(Math.hypot(i.c[0] - me.x, i.c[1] - me.y) / 10) * 10 })).sort((p, q) => p.m - q.m).slice(0, 10) : []),
    [items, me],
  );
  const kept = useMemo(() => {
    if (filter === "all" || filter === "near") return null;
    return new Set(
      items
        .filter((i) => (filter === "listed" ? i.listed : filter[0] === "w" ? i.walk === +filter[1] : i.kind === filter))
        .map((i) => i.k),
    );
  }, [items, filter]);

  const locate = () => {
    if (!navigator.geolocation) return setMsg(t("noPlace"));
    setMsg(t("locating"));
    navigator.geolocation.getCurrentPosition(
      (g) => {
        const x = (g.coords.longitude + 7.6165) * 111320 * Math.cos((33.5925 * Math.PI) / 180);
        const y = (g.coords.latitude - 33.5925) * 110940;
        if (x < -850 || x > 780 || y < -680 || y > 610) {
          setMe(null);
          return setMsg(t("outside"));
        }
        setMsg("");
        setMe({ x, y });
        flyTo({ x, y, s: 1.4 }, 900);
      },
      () => setMsg(t("noPlace")),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  };
  const choose = (f: Filter) => {
    setMsg("");
    setFilter(f);
    pick(null);
    if (f === "near") return locate();
    const l = items.filter((i) => (f === "all" ? false : f === "listed" ? i.listed : f[0] === "w" ? i.walk === +f[1] : i.kind === f));
    if (!l.length) return flyTo(start(), 900);
    const xs = l.map((i) => i.c[0]);
    const ys = l.map((i) => i.c[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const el = root.current!;
    const s = Math.min(1.7, (el.clientWidth - 130) / (x1 - x0 + 40) / U, (el.clientHeight - 170 - STRIP) / (y1 - y0 + 40) / U);
    flyTo({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (STRIP * 0.8) / (U * s), s }, 1000);
  };
  const over = (i: MapBuilding) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons || i.k === k) return;
    const el = root.current!;
    const p = pose.current;
    const x = el.clientWidth / 2 + (i.c[0] - p.x) * U * p.s;
    const y = el.clientHeight / 2 - (i.c[1] + i.top * 0.4 - p.y) * U * p.s;
    const below = y < 310;
    setTip({ k: i.k, x: Math.min(el.clientWidth - 224, Math.max(10, x - 107)), y: below ? y + 40 : y - 44, below });
  };
  const out = () => setTip(null);

  const paths = useMemo(() => items.map((i) => ({ i, base: outline(i, 0), roof: outline(i, i.top * 0.8) })), [items]);
  const routes = useMemo(
    () =>
      walks.map((w) => {
        let d = "";
        for (let n = 0; n < w.line.length; n += 2) d += `${n ? "L" : "M"}${X(w.line[n]).toFixed(1)} ${Y(w.line[n + 1]).toFixed(1)}`;
        return d;
      }),
    [walks],
  );
  const seg = (f: Filter, label: string) => (
    <button type="button" aria-pressed={filter === f} onClick={() => choose(f)}>
      {label}
    </button>
  );
  const line = (n: number) => (
    <svg viewBox="0 0 52 10" aria-hidden>
      <path d="M3 5H49" stroke="#e8662a" strokeWidth="4.5" fill="none" strokeDasharray={DASH[n]} strokeLinecap={n === 1 ? "butt" : "round"} />
    </svg>
  );
  const walkOn = filter[0] === "w" ? +filter[1] : null;
  const hovered = tip ? by.get(tip.k) : null;

  return (
    <div className="am plan" dir="ltr" data-ready={ready ? "" : undefined}>
      <div className="am-map" ref={root}>
        <div className="am-pan" ref={pan}>
          <div className="am-sheet-map" ref={sheet}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art-deco/map/plan-s-v2.webp" alt={t("planAlt")} draggable={false} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {fine && <img src="/art-deco/map/plan-v2.webp" alt="" draggable={false} />}
            <svg viewBox={`0 0 ${W0} ${H0}`} aria-hidden>
              {kept && (
                <>
                  <mask id="am-keep" maskUnits="userSpaceOnUse" x="0" y="0" width={W0} height={H0}>
                    <rect width={W0} height={H0} fill="#fff" />
                    {paths.map(({ i, base, roof }) => kept.has(i.k) && <path key={i.k} d={base + roof} fill="#000" stroke="#000" strokeWidth="7" strokeLinejoin="round" />)}
                  </mask>
                  <rect width={W0} height={H0} fill="#e6eee7" opacity=".74" mask="url(#am-keep)" />
                </>
              )}
              {routes.map((d, n) => (walkOn === null ? !kept : walkOn === n) && <path key={`u${n}`} d={d} className="am-ru" />)}
              {routes.map(
                (d, n) =>
                  (walkOn === null ? !kept : walkOn === n) && <path key={n} d={d} className={`am-rt r${n}`} />,
              )}
              {paths.map(({ i, base, roof }) => (
                <path key={i.k} d={base + roof} className={i.k === k ? "am-hit on" : "am-hit"} onClick={() => pick(i.k)} onPointerEnter={over(i)} onPointerLeave={out} />
              ))}
            </svg>
          </div>
          <div className="am-pins">
            {streets.map((s, n) => {
              let r = (Math.atan2(-(s.b[1] - s.a[1]), s.b[0] - s.a[0]) * 180) / Math.PI;
              if (r > 90) r -= 180;
              if (r < -90) r += 180;
              return (
                <span key={n} className="am-rue" style={{ "--x": X((s.a[0] + s.b[0]) / 2), "--y": Y((s.a[1] + s.b[1]) / 2), "--r": `${r.toFixed(1)}deg` } as React.CSSProperties}>
                  {s.n}
                </span>
              );
            })}
            {[[t("medina"), -420, 560], [t("park"), -560, -330]].map(([n, x, y]) => (
              <span key={n} className="am-rue am-zone" style={{ "--x": X(x as number), "--y": Y(y as number), "--r": "0deg" } as React.CSSProperties}>
                {n}
              </span>
            ))}
            {items.map((i) => {
              const [dx, dy] = OFF[i.k] ?? [22, -18];
              return (
                <button
                  key={i.k}
                  type="button"
                  className={`am-pin${i.k === k ? " on" : ""}${kept && !kept.has(i.k) ? " dim" : ""}`}
                  style={{ "--x": X(i.c[0]), "--y": Y(i.c[1], i.top * 0.5), "--dx": `${dx}px`, "--dy": `${dy}px` } as React.CSSProperties}
                  aria-label={`${i.n}, ${i.name}`}
                  onClick={() => pick(i.k)}
                  onPointerEnter={over(i)}
                  onPointerLeave={out}
                >
                  <i>{i.n}</i>
                  {i.kind && <Icon kind={i.kind} />}
                </button>
              );
            })}
            {me && <span className="am-me" style={{ "--x": X(me.x), "--y": Y(me.y) } as React.CSSProperties} role="img" aria-label={t("you")} />}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!ready && <img className="am-poster" src="/art-deco/map/plan.webp?v=2" alt="" />}
        {tip && hovered && (
          <div className="am-tip" style={{ left: tip.x, top: tip.y, transform: tip.below ? undefined : "translateY(-100%)" }} dir={dir}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hovered.slug ? hovered.photo : `/art-deco/map/c/${hovered.k}.webp?v=2`} alt="" />
            <span>
              <b>{hovered.short}</b>
              {hovered.line}
              {hovered.listed && <span className="am-li">{t("listed")}</span>}
            </span>
          </div>
        )}
        <div className="am-seg" role="group" aria-label={t("filters")}>
          {seg("all", t("wholePlan"))}
          {seg("listed", t("listed"))}
          {seg("cinema", t("cinemas"))}
          {seg("hotel", t("hotels"))}
          {seg("near", t("aroundMe"))}
        </div>
        {msg && (
          <p className="am-msg" role="status" dir="auto">
            {msg}
          </p>
        )}
        <div className="am-scale" aria-hidden>
          <svg viewBox="-10 -28 20 44">
            <path d="M0 -26L9 0L0 -6L-9 0Z" fill="#2f5d4c" />
            <text y="15" textAnchor="middle" fontWeight="700" fontSize="14" fill="#2f5d4c">
              N
            </text>
          </svg>
          <span ref={bar}>
            <b ref={barText} />
          </span>
        </div>
        <div className="am-tools">
          <button type="button" onClick={() => flyTo(zoomAt(1.7), 350)} aria-label={t("zoomIn")}>
            +
          </button>
          <button type="button" onClick={() => flyTo(zoomAt(1 / 1.7), 350)} aria-label={t("zoomOut")}>
            −
          </button>
        </div>
        <p className="am-credit">
          <Osm />
        </p>
      </div>
      <aside className="am-side" ref={side}>
        {b ? (
          <Sheet b={b} items={items} onPick={pick} />
        ) : (
          <div className="am-list">
            <h1 dir={dir}>{t("planH1")}</h1>
            <p className="am-lead" dir="auto">
              {t("planLead", { n: items.length })}
            </p>
            {filter === "near" && near.length > 0 && (
              <>
                <h3>{t("nearest")}</h3>
                <ul>
                  {near.map(({ i, m }) => (
                    <Row key={i.k} b={i} onPick={pick} note={`${i.n}${dir === "rtl" ? "،" : ","} ${t("metres", { m })}`} />
                  ))}
                </ul>
              </>
            )}
            {(filter === "listed" || filter === "cinema" || filter === "hotel") && (
              <>
                <h3>
                  {t(filter === "listed" ? "listed" : filter === "cinema" ? "cinemas" : "hotels")}, {kept!.size}
                </h3>
                <ul>
                  {items.filter((i) => kept!.has(i.k)).map((i) => (
                    <Row key={i.k} b={i} onPick={pick} />
                  ))}
                </ul>
              </>
            )}
            {(filter === "all" || walkOn !== null || (filter === "near" && !near.length)) &&
              walks.map((w, n) => (
                <section key={w.name} className={`am-walk${walkOn !== null && walkOn !== n ? " off" : ""}`} dir={dir}>
                  <h2>
                    <button type="button" aria-pressed={walkOn === n} onClick={() => choose(walkOn === n ? "all" : (`w${n}` as Filter))}>
                      {line(n)}
                      <span>{w.name}</span>
                      <span>{t("km", { n: km(w.m, locale) })}</span>
                    </button>
                  </h2>
                  <ol>
                    {items.filter((i) => i.walk === n).map((i) => (
                      <li key={i.k}>
                        <button type="button" onClick={() => pick(i.k)}>
                          <i>{i.n}</i>
                          <span className={i.listed ? "l" : undefined}>{i.short}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            <div className="am-key" dir="auto">
              <svg viewBox="0 0 34 20" aria-hidden>
                <rect x="1" y="1" width="32" height="18" fill="#f0743a" stroke="#a8431a" strokeWidth="1.6" />
              </svg>
              <b>◆ {t("listedKey")}</b>
              <svg viewBox="0 0 34 20" aria-hidden>
                <rect x="1" y="1" width="32" height="18" fill="#fde3d3" stroke="#a8431a" strokeWidth="1.6" />
              </svg>
              <span>{t("otherKey")}</span>
              <svg viewBox="0 0 34 20" aria-hidden>
                <path d="M0 10H34" stroke="#2f5d4c" strokeWidth="5" />
                <path d="M0 10H34" stroke="#fff" strokeWidth="1.6" strokeDasharray="5 5" />
              </svg>
              <span>{t("tram")}</span>
            </div>
            <p className="am-out" dir="auto">
              {t("outOfFrame")}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
