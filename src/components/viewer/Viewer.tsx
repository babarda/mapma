"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { cn } from "@/lib/utils";

// The full-screen photo viewer, shared by the map, the gallery, the photo pages
// and the art deco pages.
//   Phone: swipe to change photo, pinch or double-tap to zoom, one finger to
//   move around, swipe down to close, tap to hide the controls.
//   PC: click or wheel to zoom at the pointer, drag to move around, arrows to
//   change photo, + - 0 for zoom, Escape goes back to the whole photo, then closes.

export interface ViewerItem {
  key: string;
  src: string;
  thumb?: string;
  title: string;
  meta?: string;
}

interface Props {
  items: ViewerItem[];
  at: number;
  onStep: (index: number) => void;
  onClose: () => void;
  /** Details of the current photo: side panel on PC, bottom sheet on phones. */
  panel?: React.ReactNode;
  /** Address to share for the current photo. */
  shareUrl?: string;
  /** Position to print when `items` is only a part of the series. */
  offset?: number;
  total?: number;
  lang?: string;
}

type Pos = { s: number; x: number; y: number };
type Size = { w: number; h: number };
type Box = { W: number; H: number; t: number; r: number; b: number; l: number };

const MOVE = 260;
const ZOOM_MS = 220;
const TAP_GAP = 280;
const WIDE = 1024;
// A phone held sideways: arrows at the sides and no caption, to leave the height to the photo.
const FLAT = 500;
const HINT_KEY = "mapma-viewer-hint";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Whole photo inside the free area. Small scans grow up to 2.5 times. */
function fitSize(n: Size, b: Box): Size {
  const k = Math.min((b.W - b.l - b.r) / n.w, (b.H - b.t - b.b) / n.h, 2.5);
  return { w: Math.max(1, n.w * k), h: Math.max(1, n.h * k) };
}

const centre = (b: Box) => ({ x: (b.l - b.r) / 2, y: (b.t - b.b) / 2 });

/** Four times the whole photo, or twice the pixels of the scan when that is more. */
const maxScale = (n: Size, fit: Size) => Math.max(4, (n.w / fit.w) * 2);

/** Keeps the photo on screen: its edges never come further in than the free area. */
function bound(z: Pos, fit: Size, b: Box): Pos {
  const c = centre(b);
  const w = fit.w * z.s;
  const h = fit.h * z.s;
  const x =
    w <= b.W - b.l - b.r ? c.x : clamp(z.x, b.W / 2 - b.r - w / 2, -b.W / 2 + b.l + w / 2);
  const y =
    h <= b.H - b.t - b.b ? c.y : clamp(z.y, b.H / 2 - b.b - h / 2, -b.H / 2 + b.t + h / 2);
  return { s: z.s, x, y };
}

const roundBtn =
  "flex shrink-0 items-center justify-center rounded-full bg-parchment text-ink shadow-[0_1px_8px_rgba(0,0,0,.55)] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment disabled:pointer-events-none disabled:opacity-0";
const barBtn =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-parchment transition hover:bg-parchment/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-parchment disabled:opacity-35";

export default function Viewer({
  items,
  at,
  onStep,
  onClose,
  panel,
  shareUrl,
  offset = 0,
  total,
  lang,
}: Props) {
  const t = useTranslations("Viewer");
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const imgs = useRef(new Map<string, HTMLImageElement>());
  const natural = useRef(new Map<string, Size>());

  const [ready, setReady] = useState<Record<string, "ok" | "error">>({});
  const [pct, setPct] = useState(100);
  const [bare, setBare] = useState(false);
  const [info, setInfo] = useState(() => window.innerWidth >= WIDE);
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hint, setHint] = useState<"touch" | "mouse" | null>(null);

  const item = items[at];
  const zoomed = pct > 101;
  // Next is on the left in Arabic, for the arrows, the keys and the swipe.
  const rtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const side = rtl ? -1 : 1;
  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------- Placing the photos ----------------
  const z = useRef<Pos>({ s: 1, x: 0, y: 0 });
  const live = useRef({ at, items, bare, info, side, onStep, onClose });
  live.current = { at, items, bare, info, side, onStep, onClose };

  const box = useCallback((): Box => {
    const W = stage.current?.clientWidth ?? 1;
    const H = stage.current?.clientHeight ?? 1;
    if (live.current.bare) return { W, H, t: 0, r: 0, b: 0, l: 0 };
    const gutter = window.innerWidth >= WIDE || window.innerHeight <= FLAT ? 84 : 0;
    // On a phone the photo moves up into the space above the open details.
    const sheet =
      live.current.info && window.innerWidth < WIDE
        ? (root.current?.querySelector("aside")?.offsetHeight ?? 0)
        : 0;
    return {
      W,
      H,
      t: (top.current?.offsetHeight ?? 0) + 4,
      b: Math.max(bottom.current?.offsetHeight ?? 0, sheet) + 4,
      l: gutter,
      r: gutter,
    };
  }, []);

  // Zoom changes the real width and height, never a CSS scale: the browser then
  // draws the scan again at each size, and the details stay sharp.
  const put = useCallback((key: string, n: Size, b: Box, p: Pos, ms = 0) => {
    const el = imgs.current.get(key);
    if (!el) return;
    const f = fitSize(n, b);
    const e = `${ms}ms cubic-bezier(.2,.8,.2,1)`;
    el.style.transition = ms ? `width ${e}, height ${e}, transform ${e}` : "none";
    el.style.width = `${f.w * p.s}px`;
    el.style.height = `${f.h * p.s}px`;
    el.style.transform = `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`;
  }, []);

  const current = useCallback(() => {
    const it = live.current.items[live.current.at];
    const n = it && natural.current.get(it.key);
    if (!n) return null;
    const b = box();
    return { key: it.key, n, b, fit: fitSize(n, b) };
  }, [box]);

  const show = useCallback(
    (p: Pos, ms = 0) => {
      const c = current();
      if (!c) return;
      z.current = p;
      put(c.key, c.n, c.b, p, ms && calm() ? 0 : ms);
      setPct(Math.round(p.s * 100));
    },
    [current, put],
  );

  const reset = useCallback(
    (ms = 0) => {
      const b = box();
      const p = { s: 1, ...centre(b) };
      z.current = p;
      for (const it of live.current.items.slice(Math.max(0, live.current.at - 1), live.current.at + 2)) {
        const n = natural.current.get(it.key);
        if (n) put(it.key, n, b, p, ms && calm() ? 0 : ms);
      }
      setPct(100);
    },
    [box, put],
  );

  /** Zoom to `s`, keeping the point (px, py) of the stage under the finger. */
  const zoomAt = useCallback(
    (s: number, px: number, py: number, ms = 0) => {
      const c = current();
      if (!c) return;
      const to = clamp(s, 1, maxScale(c.n, c.fit));
      if (to <= 1.01) return reset(ms);
      const cx = px - c.b.W / 2;
      const cy = py - c.b.H / 2;
      const k = to / z.current.s;
      show(
        bound({ s: to, x: cx - (cx - z.current.x) * k, y: cy - (cy - z.current.y) * k }, c.fit, c.b),
        ms,
      );
    },
    [current, reset, show],
  );

  /** First step of zoom: at least 2.5 times, and enough to fill the screen. */
  const toggleZoom = useCallback(
    (px?: number, py?: number) => {
      const c = current();
      if (!c) return;
      if (z.current.s > 1.01) return reset(ZOOM_MS);
      const fill = Math.max(c.b.W / c.fit.w, c.b.H / c.fit.h);
      zoomAt(Math.max(2.5, Math.min(fill, 5)), px ?? c.b.W / 2, py ?? c.b.H / 2, ZOOM_MS);
    },
    [current, reset, zoomAt],
  );

  const zoomBy = useCallback(
    (k: number) => {
      const c = current();
      if (c) zoomAt(z.current.s * k, c.b.W / 2, c.b.H / 2, ZOOM_MS);
    },
    [current, zoomAt],
  );

  // A new photo, a loaded scan, hidden controls: back to the whole photo.
  useLayoutEffect(() => {
    if (track.current) {
      track.current.style.transition = "none";
      track.current.style.transform = "none";
    }
    reset();
  }, [at, items, reset]);
  useLayoutEffect(() => {
    if (z.current.s <= 1.01 || info) reset(ZOOM_MS);
  }, [bare, info, reset]);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    // The screen turns or the bars change height: a zoomed photo stays zoomed.
    const ro = new ResizeObserver(() => {
      const c = current();
      if (c && z.current.s > 1.01) show(bound(z.current, c.fit, c.b));
      else reset();
    });
    ro.observe(el);
    if (bottom.current) ro.observe(bottom.current);
    return () => ro.disconnect();
  }, [current, reset, show]);

  function loaded(key: string, el: HTMLImageElement) {
    if (!el.naturalWidth || natural.current.has(key)) return;
    natural.current.set(key, { w: el.naturalWidth, h: el.naturalHeight });
    const b = box();
    const isCurrent = live.current.items[live.current.at]?.key === key;
    if (isCurrent) z.current = { s: 1, ...centre(b) };
    put(key, natural.current.get(key) as Size, b, { s: 1, ...centre(b) });
    setReady((r) => ({ ...r, [key]: "ok" }));
  }

  // The photo after next is fetched ahead, so a quick reader never waits.
  useEffect(() => {
    const far = items[at + 2];
    if (far) new Image().src = far.src;
  }, [at, items]);

  // ---------------- Changing photo ----------------
  const slide = useRef<{ timer: number; to: number } | null>(null);

  const settle = useCallback(() => {
    if (!slide.current) return live.current.at;
    window.clearTimeout(slide.current.timer);
    const { to } = slide.current;
    slide.current = null;
    return to;
  }, []);
  useEffect(() => () => void settle(), [settle]);

  const move = useCallback(
    (px: number, ms: number) => {
      if (!track.current) return;
      track.current.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1)` : "none";
      track.current.style.transform = `translate3d(${px}px,0,0)`;
    },
    [],
  );

  const go = useCallback(
    (d: 1 | -1) => {
      const { items: list, onStep: step, side: sd } = live.current;
      const busy = slide.current !== null;
      const from = settle();
      const to = clamp(from + d, 0, list.length - 1);
      if (to === from) {
        if (busy) return step(to);
        // First or last photo: a short bounce says so.
        move(-d * sd * 36, 120);
        window.setTimeout(() => move(0, 180), 120);
        return;
      }
      // Pressed again during the slide, or animations off: jump at once.
      if (busy || calm()) return step(to);
      if (z.current.s > 1.01) reset();
      move(-d * sd * (stage.current?.clientWidth ?? 0), MOVE);
      slide.current = {
        to,
        timer: window.setTimeout(() => {
          slide.current = null;
          step(to);
        }, MOVE),
      };
    },
    [move, reset, settle],
  );

  // ---------------- Fingers and mouse ----------------
  const g = useRef({
    pts: new Map<number, { x: number; y: number }>(),
    mode: "idle" as "idle" | "press" | "pan" | "swipe" | "pull" | "pinch",
    x0: 0,
    y0: 0,
    t0: 0,
    from: { s: 1, x: 0, y: 0 } as Pos,
    dist: 1,
    mid: { x: 0, y: 0 },
    tapAt: 0,
    tapX: 0,
    tapY: 0,
    tapTimer: 0,
  });

  const local = (e: { clientX: number; clientY: number }) => {
    const r = (stage.current as HTMLDivElement).getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const pull = (dy: number, ms: number) => {
    move(0, ms);
    if (track.current) track.current.style.transform = `translate3d(0,${dy}px,0)`;
    if (root.current)
      root.current.style.backgroundColor = dy
        ? `rgba(20,16,12,${clamp(1 - Math.abs(dy) / 500, 0.35, 1)})`
        : "";
  };

  function startPinch() {
    const [a, b] = Array.from(g.current.pts.values());
    g.current.mode = "pinch";
    g.current.dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    g.current.mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    g.current.from = { ...z.current };
    move(0, 0);
  }

  function onDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (slide.current) return;
    const s = g.current;
    stage.current?.setPointerCapture(e.pointerId);
    const p = local(e);
    s.pts.set(e.pointerId, p);
    if (s.pts.size === 2) return startPinch();
    if (s.pts.size > 2) return;
    Object.assign(s, { mode: "press", x0: p.x, y0: p.y, t0: performance.now(), from: { ...z.current } });
  }

  function onMove(e: React.PointerEvent) {
    const s = g.current;
    if (!s.pts.has(e.pointerId)) return;
    const p = local(e);
    s.pts.set(e.pointerId, p);

    if (s.mode === "pinch") {
      if (s.pts.size < 2) return;
      const c = current();
      if (!c) return;
      const [a, b] = Array.from(s.pts.values());
      const max = maxScale(c.n, c.fit);
      const to = clamp((s.from.s * Math.hypot(a.x - b.x, a.y - b.y)) / s.dist, 0.7, max * 1.15);
      const k = to / s.from.s;
      const mx = (a.x + b.x) / 2 - c.b.W / 2;
      const my = (a.y + b.y) / 2 - c.b.H / 2;
      show({
        s: to,
        x: mx - (s.mid.x - c.b.W / 2 - s.from.x) * k,
        y: my - (s.mid.y - c.b.H / 2 - s.from.y) * k,
      });
      return;
    }

    const dx = p.x - s.x0;
    const dy = p.y - s.y0;
    if (s.mode === "press") {
      if (Math.hypot(dx, dy) < 8) return;
      if (z.current.s > 1.01) s.mode = "pan";
      else if (Math.abs(dx) > Math.abs(dy)) s.mode = "swipe";
      else if (e.pointerType !== "mouse") s.mode = "pull";
      else return;
    }
    if (s.mode === "pan") {
      const c = current();
      if (c) show(bound({ s: z.current.s, x: s.from.x + dx, y: s.from.y + dy }, c.fit, c.b));
    } else if (s.mode === "swipe") {
      const d = (dx < 0 ? 1 : -1) * live.current.side;
      const open = live.current.items[live.current.at + d];
      move(open ? dx : dx * 0.25, 0);
    } else if (s.mode === "pull") {
      pull(dy > 0 ? dy : dy * 0.3, 0);
    }
  }

  function onUp(e: React.PointerEvent) {
    const s = g.current;
    if (!s.pts.delete(e.pointerId)) return;
    const cancelled = e.type === "pointercancel";

    if (s.mode === "pinch") {
      const c = current();
      if (c) {
        const max = maxScale(c.n, c.fit);
        if (z.current.s < 1.05) reset(ZOOM_MS);
        else show(bound({ ...z.current, s: Math.min(z.current.s, max) }, c.fit, c.b), ZOOM_MS);
      }
      // The finger that stays keeps moving the photo, without a jump.
      const rest = Array.from(s.pts.values())[0];
      if (rest) Object.assign(s, { mode: z.current.s > 1.01 ? "pan" : "idle", x0: rest.x, y0: rest.y, from: { ...z.current } });
      else s.mode = "idle";
      return;
    }

    const p = local(e);
    const dx = p.x - s.x0;
    const dy = p.y - s.y0;
    const speed = 1000 / Math.max(16, performance.now() - s.t0);
    const mode = s.mode;
    if (s.pts.size === 0) s.mode = "idle";

    if (mode === "swipe") {
      const W = stage.current?.clientWidth ?? 1;
      const far = Math.abs(dx) > W * 0.22 || (Math.abs(dx) > 24 && Math.abs(dx) * speed > 450);
      const d = ((dx < 0 ? 1 : -1) * live.current.side) as 1 | -1;
      if (!cancelled && far && live.current.items[live.current.at + d]) go(d);
      else move(0, 200);
    } else if (mode === "pull") {
      if (!cancelled && (dy > 120 || (dy > 40 && dy * speed > 600))) return live.current.onClose();
      pull(0, 200);
      if (!cancelled && dy < -60 && panel) setInfo(true);
    } else if (mode === "press" && !cancelled) {
      tap(p, e.pointerType);
    }
  }

  function onPhoto(p: { x: number; y: number }): boolean {
    const c = current();
    if (!c) return false;
    const dx = Math.abs(p.x - c.b.W / 2 - z.current.x);
    const dy = Math.abs(p.y - c.b.H / 2 - z.current.y);
    return dx <= (c.fit.w * z.current.s) / 2 && dy <= (c.fit.h * z.current.s) / 2;
  }

  function tap(p: { x: number; y: number }, kind: string) {
    const s = g.current;
    const now = performance.now();
    const twice = now - s.tapAt < TAP_GAP && Math.hypot(p.x - s.tapX, p.y - s.tapY) < 40;
    s.tapAt = twice ? 0 : now;
    s.tapX = p.x;
    s.tapY = p.y;
    if (kind === "mouse") {
      // One click zooms in on that point, the next one shows the whole photo.
      // The second click of a double click is ignored.
      if (twice) return;
      if (onPhoto(p)) toggleZoom(p.x, p.y);
      else live.current.onClose();
      return;
    }
    window.clearTimeout(s.tapTimer);
    if (twice) return toggleZoom(p.x, p.y);
    s.tapTimer = window.setTimeout(() => {
      if (live.current.info && panel && window.innerWidth < WIDE) setInfo(false);
      else setBare((v) => !v);
    }, TAP_GAP);
  }
  useEffect(() => {
    const s = g.current;
    return () => window.clearTimeout(s.tapTimer);
  }, []);

  // Wheel and trackpad pinch. React's own wheel listener cannot stop the page.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;
      const p = local(e);
      zoomAt(z.current.s * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // ---------------- Keyboard, focus, page behind ----------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key === "Tab" && root.current) {
        const f = Array.from(
          root.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input,textarea"),
        ).filter((x) => x.offsetParent !== null && x.tabIndex >= 0);
        const first = f[0];
        const last = f[f.length - 1];
        const out = !root.current.contains(document.activeElement);
        if (e.shiftKey && (out || document.activeElement === first || document.activeElement === root.current)) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && (out || document.activeElement === last)) {
          e.preventDefault();
          first?.focus();
        }
        return;
      }
      // While a comment is being written, the keys belong to the text.
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) {
        if (e.key === "Escape") el.blur();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" && z.current.s > 1.01) reset(ZOOM_MS);
      else if (e.key === "Escape") live.current.onClose();
      else if (e.key === "ArrowRight") go(live.current.side as 1 | -1);
      else if (e.key === "ArrowLeft") go(-live.current.side as 1 | -1);
      else if (e.key === "+" || e.key === "=") zoomBy(1.6);
      else if (e.key === "-") zoomBy(1 / 1.6);
      else if (e.key === "0") reset(ZOOM_MS);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, reset, zoomBy]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus({ preventScroll: true });
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("fullscreenchange", onFull);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  // The gestures are explained once per browser.
  useEffect(() => {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      return;
    }
    setHint(window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse");
  }, []);
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(null), 5000);
    return () => window.clearTimeout(id);
  }, [hint]);

  async function share() {
    const url = shareUrl ? new URL(shareUrl, window.location.href).href : window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: item.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the visitor closed the share window */
    }
  }

  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen().catch(() => {});
  }

  if (!item) return null;

  const near = items.map((it, i) => ({ it, i })).slice(Math.max(0, at - 1), at + 2);
  const strip = items.map((it, i) => ({ it, i })).slice(Math.max(0, at - 8), at + 9);
  const count = total ?? items.length;
  const hasPrev = at > 0;
  const hasNext = at < items.length - 1;
  const hide = bare ? "pointer-events-none opacity-0" : "opacity-100";

  const arrow = (d: 1 | -1, extra: string) => (
    <button
      type="button"
      onClick={() => go(d)}
      disabled={d === 1 ? !hasNext : !hasPrev}
      aria-label={d === 1 ? t("next") : t("prev")}
      className={cn(roundBtn, "h-12 w-12", extra)}
    >
      {(d === 1) !== rtl ? (
        <ChevronRight className="h-7 w-7" strokeWidth={2.5} />
      ) : (
        <ChevronLeft className="h-7 w-7" strokeWidth={2.5} />
      )}
    </button>
  );

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      tabIndex={-1}
      className="fixed inset-0 z-[1000] flex h-dvh select-none overflow-hidden bg-[#14100c] text-parchment outline-none"
    >
      <div className="relative min-w-0 flex-1">
        {/* ---------------- The photos ---------------- */}
        <div
          ref={stage}
          data-viewer-stage
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className={cn(
            "absolute inset-0 overflow-hidden",
            zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
          )}
          style={{ touchAction: "none" }}
        >
          <div ref={track} className="absolute inset-0">
            {near.map(({ it, i }) => (
              <div
                key={it.key}
                aria-hidden={i !== at}
                className="absolute inset-0"
                style={{ transform: `translateX(${(i - at) * side * 100}%)` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={(el) => {
                    if (!el) return void imgs.current.delete(it.key);
                    imgs.current.set(it.key, el);
                    if (el.complete) loaded(it.key, el);
                  }}
                  src={it.src}
                  // Ahead of the thumbnails still waiting in the gallery behind.
                  fetchPriority={i === at ? "high" : "auto"}
                  alt={i === at ? it.title : ""}
                  draggable={false}
                  onLoad={(e) => loaded(it.key, e.currentTarget)}
                  onError={() => setReady((r) => ({ ...r, [it.key]: "error" }))}
                  className={cn(
                    "absolute left-1/2 top-1/2 max-w-none",
                    ready[it.key] === "ok" ? "opacity-100" : "opacity-0",
                  )}
                />
                {ready[it.key] !== "ok" && (
                  <p className="absolute inset-0 flex items-center justify-center text-sm text-parchment/70">
                    {ready[it.key] === "error" ? t("failed") : t("loading")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ---------------- Top bar ---------------- */}
        <div
          ref={top}
          className={cn(
            "absolute inset-x-0 top-0 flex items-center gap-1 bg-[#14100c]/80 px-2 py-1.5 transition-opacity lg:px-4",
            hide,
          )}
        >
          <span dir="ltr" className="px-2 text-sm tabular-nums" aria-live="polite">
            {at + 1 + offset} / {count}
          </span>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => toggleZoom()}
            aria-label={zoomed ? t("whole") : t("zoomIn")}
            className={cn(barBtn, "lg:hidden")}
          >
            {zoomed ? <ZoomOut className="h-6 w-6" /> : <ZoomIn className="h-6 w-6" />}
          </button>
          <div className="hidden items-center lg:flex">
            <button type="button" onClick={() => zoomBy(1 / 1.6)} disabled={!zoomed} aria-label={t("zoomOut")} title={t("zoomOut")} className={barBtn}>
              <Minus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => reset(ZOOM_MS)}
              title={t("whole")}
              aria-label={`${t("whole")} (${pct} %)`}
              className="h-11 w-16 rounded-full text-sm tabular-nums transition hover:bg-parchment/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-parchment"
            >
              {pct} %
            </button>
            <button type="button" onClick={() => zoomBy(1.6)} aria-label={t("zoomIn")} title={t("zoomIn")} className={barBtn}>
              <Plus className="h-5 w-5" />
            </button>
            {document.fullscreenEnabled && (
              <button type="button" onClick={toggleFull} aria-label={full ? t("exitFull") : t("full")} title={full ? t("exitFull") : t("full")} className={barBtn}>
                {full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
              </button>
            )}
          </div>
          <button type="button" onClick={share} aria-label={t("share")} title={t("share")} className={barBtn}>
            <Share2 className="h-5 w-5" />
          </button>
          {panel && (
            <button
              type="button"
              onClick={() => setInfo((v) => !v)}
              aria-pressed={info}
              aria-label={info ? t("hideDetails") : t("details")}
              title={info ? t("hideDetails") : t("details")}
              className={cn(barBtn, "hidden lg:flex [@media(max-height:500px)]:flex", info && "bg-parchment/20")}
            >
              <Info className="h-5 w-5" />
            </button>
          )}
          <button type="button" onClick={() => onClose()} aria-label={t("close")} title={t("close")} className={cn(roundBtn, "ms-1 h-11 w-11")}>
            <X className="h-6 w-6" strokeWidth={2.5} />
          </button>
        </div>

        {/* ---------------- PC: arrows beside the photo ---------------- */}
        <div className="pointer-events-none absolute inset-x-4 top-1/2 hidden -translate-y-1/2 justify-between lg:flex [@media(max-height:500px)]:flex">
          {arrow(-1, "pointer-events-auto")}
          {arrow(1, "pointer-events-auto")}
        </div>

        {/* ---------------- Bottom: caption, phone arrows, PC film strip ---------------- */}
        <div
          ref={bottom}
          className={cn("absolute inset-x-0 bottom-0 bg-[#14100c]/80 transition-opacity", hide)}
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="flex items-center gap-3 px-3 py-2.5 lg:hidden [@media(max-height:500px)]:hidden">
            {arrow(-1, "")}
            {/* The caption keeps its place under the button, so the bar keeps its height. */}
            <div className="relative min-w-0 flex-1 text-center">
              <div className={zoomed ? "invisible" : undefined}>
                <p lang={lang} className="line-clamp-2 font-display text-[15px] leading-snug">
                  {item.title}
                </p>
                {item.meta && <p className="truncate text-xs text-parchment/75">{item.meta}</p>}
                {panel && (
                  <button type="button" onClick={() => setInfo(true)} className="min-h-[36px] px-4 text-sm underline underline-offset-4">
                    {t("details")}
                  </button>
                )}
              </div>
              {zoomed && (
                <button type="button" onClick={() => reset(ZOOM_MS)} className="absolute inset-0 w-full text-sm font-medium underline underline-offset-4">
                  {t("whole")}
                </button>
              )}
            </div>
            {arrow(1, "")}
          </div>
          <div className="hidden lg:block">
            {!(panel && info) && (
              <p lang={lang} className="px-24 pt-2 text-center font-display text-base leading-snug">
                {item.title}
                {item.meta && <span className="ms-3 font-body text-sm text-parchment/75">{item.meta}</span>}
              </p>
            )}
            {items.length > 1 && items.some((i) => i.thumb) && (
              <ul className="flex justify-center gap-1.5 overflow-hidden px-4 py-2.5 [@media(max-height:560px)]:hidden">
                {strip.map(({ it, i }) => (
                  <li key={it.key} className="shrink-0">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        settle();
                        onStep(i);
                      }}
                      aria-label={it.title}
                      aria-current={i === at}
                      title={it.title}
                      className={cn(
                        "block h-12 w-16 overflow-hidden rounded-sm transition",
                        i === at
                          ? "opacity-100 outline outline-2 outline-parchment"
                          : "opacity-55 hover:opacity-100",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={it.thumb ?? it.src} alt="" draggable={false} className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {(hint || copied) && (
          <p
            role="status"
            className="pointer-events-none absolute left-1/2 top-20 w-max max-w-[86%] -translate-x-1/2 rounded-lg bg-parchment px-4 py-2 text-center text-sm text-ink shadow-frame"
          >
            {copied ? t("copied") : hint === "touch" ? t("hintTouch") : t("hintMouse")}
          </p>
        )}
      </div>

      {/* ---------------- Details ---------------- */}
      {panel && info && <Sheet label={t("details")} closeLabel={t("hideDetails")} onClose={() => setInfo(false)} page={item.key}>{panel}</Sheet>}
    </div>,
    document.body,
  );
}

/** Side panel on PC. On phones, a sheet that closes with its button or a pull down. */
function Sheet({
  label,
  closeLabel,
  onClose,
  page,
  children,
}: {
  label: string;
  closeLabel: string;
  onClose: () => void;
  /** A new photo starts at the top of its text. */
  page: string;
  children: React.ReactNode;
}) {
  const el = useRef<HTMLElement>(null);
  const y0 = useRef<number | null>(null);
  const drag = (y: number) => {
    if (el.current) el.current.style.transform = y > 0 ? `translateY(${y}px)` : "";
  };
  return (
    <aside
      ref={el}
      aria-label={label}
      className="absolute inset-x-0 bottom-0 z-10 flex max-h-[76dvh] select-text flex-col rounded-t-2xl bg-parchment text-ink shadow-[0_-8px_30px_rgba(0,0,0,.5)] lg:static lg:max-h-none lg:w-[380px] lg:shrink-0 lg:rounded-none lg:shadow-none xl:w-[420px]"
    >
      <div
        className="flex shrink-0 select-none items-center justify-between border-b border-sepia-200 py-1 pe-2 ps-5 lg:hidden"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          y0.current = e.clientY;
        }}
        onPointerMove={(e) => {
          if (y0.current !== null) drag(e.clientY - y0.current);
        }}
        onPointerUp={(e) => {
          const dy = y0.current === null ? 0 : e.clientY - y0.current;
          y0.current = null;
          if (dy > 70) onClose();
          else drag(0);
        }}
        onPointerCancel={() => {
          y0.current = null;
          drag(0);
        }}
      >
        <span className="text-sm font-medium">{label}</span>
        <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-11 w-11 items-center justify-center rounded-full text-ink">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div key={page} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </aside>
  );
}
