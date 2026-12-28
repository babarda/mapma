"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import type { MapBuilding } from "@/lib/artDeco";
import type { Engine, View } from "./engine";

/** Roof height of the two buildings with towers, metres. */
const BODY: Record<string, number> = { h10: 18, "sacre-coeur": 34 };

/** Starts the 3D view in the browser; three.js is only downloaded here. */
export function useEngine(p: {
  canvas: RefObject<HTMLCanvasElement>;
  stems: RefObject<SVGPathElement>;
  items: MapBuilding[];
  night?: boolean;
  view: View;
  onPick: (k: string | null) => void;
  onAway?: (list: string) => void;
}) {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const cb = useRef(p);
  cb.current = p;

  useEffect(() => {
    let dead = false;
    let e: Engine | undefined;
    (async () => {
      const test = document.createElement("canvas").getContext("webgl2");
      if (!test) throw new Error("webgl2");
      test.getExtension("WEBGL_lose_context")?.loseContext();
      const { createEngine } = await import("./engine");
      const canvas = cb.current.canvas.current;
      if (dead || !canvas) return;
      const o = cb.current;
      e = createEngine({
        canvas,
        stems: o.stems.current,
        base: "/art-deco/map/",
        items: o.items.map((i) => ({ k: i.k, foot: i.foot, c: i.c, top: i.top, body: BODY[i.k], page: !!i.slug })),
        night: o.night,
        lite: window.matchMedia("(max-width: 900px), (pointer: coarse)").matches,
        view: o.view,
        onProgress: (v) => !dead && setProgress(v),
        onPick: (k) => cb.current.onPick(k),
        onAway: (l) => cb.current.onAway?.(l),
      });
      await e.done;
    })().catch(() => !dead && setFailed(true));
    // the labels wait for the first full picture, not for the fine details
    const wait = setInterval(() => {
      if (e?.ready()) {
        clearInterval(wait);
        document.fonts.ready.then(() => !dead && setEngine(e!));
      }
    }, 80);
    return () => {
      dead = true;
      clearInterval(wait);
      e?.dispose();
    };
  }, []);

  return { engine, failed: failed && !engine, progress };
}

/** Distance from which the whole building fits in the picture. */
export function fit(b: MapBuilding) {
  const f = b.foot[0];
  let r = 0;
  for (let i = 0; i < f.length; i += 2) r = Math.max(r, Math.hypot(f[i] / 10 - b.c[0], f[i + 1] / 10 - b.c[1]));
  return (Math.max(r * 1.75, b.top * 1.35, 22) / Math.tan((15 * Math.PI) / 180)) * 0.62;
}
