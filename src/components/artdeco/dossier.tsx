import { Rich } from "@/components/artdeco/parts";
import type { DatedRow } from "@/lib/artDeco";

// Parts of the reference dossier of a building (layout B, chosen 27 Dec 2026).

/** Short source under a sourced line. */
export function Note({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <span className="ad-note">
      <Rich>{children}</Rich>
    </span>
  );
}

const yearOf = (d: string) => {
  const m = d.match(/\b(1[89]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
};

/** First words of an event, cut at a word, for the time band. */
const short = (s: string, max = 46) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${cut.slice(0, at > 20 ? at : max).replace(/[ ,;:]+$/, "")}…`;
};

const W = 1320; // design width of the band, the width of the article column
const LW = 172; // label width
const STEP = 52; // height of one label row

/**
 * Time band of the chronology: years before 1945 get most of the width,
 * since the building's story is dense there. Shown on wide screens only;
 * the full chronology follows as a list.
 */
export function Band({ rows }: { rows: DatedRow[] }) {
  const seen = new Set<number>();
  let ev = rows
    .map((r) => ({ y: yearOf(r.date), r }))
    .filter((e): e is { y: number; r: DatedRow } => e.y !== null && !seen.has(e.y) && !!seen.add(e.y))
    .sort((a, b) => a.y - b.y);
  if (ev.length < 3) return null;
  if (ev.length > 11) {
    const pick = new Set<number>();
    for (let k = 0; k < 11; k++) pick.add(Math.round((k * (ev.length - 1)) / 10));
    ev = ev.filter((_, n) => pick.has(n));
  }
  const start = Math.min(Math.floor((ev[0].y - 3) / 10) * 10, 1930);
  const P: [number, number][] = [
    [start, 0],
    [1945, 0.62],
    [1965, 0.78],
    [2030, 1],
  ];
  const X = (y: number) => {
    for (let k = 1; k < P.length; k++) {
      const [a0, f0] = P[k - 1];
      const [a1, f1] = P[k];
      if (y <= a1) return (f0 + ((y - a0) / (a1 - a0)) * (f1 - f0)) * W;
    }
    return W;
  };
  type Placed = { x: number; row: number; below: boolean; r: DatedRow };
  const placed: Placed[] = [];
  // Above the axis a label runs right of its dot: place right to left, so an earlier label
  // sits higher and no later stem crosses it. Below the axis a label runs left of its dot:
  // place left to right, so a later label sits lower and its stem passes right of the others.
  const all = ev.map((e) => ({ x: X(e.y), r: e.r }));
  const ups = all.filter((e) => e.x <= W - LW - 10).reverse();
  const downs = all.filter((e) => e.x > W - LW - 10);
  for (const e of ups) {
    const near = placed.filter((p) => !p.below && p.x > e.x && p.x <= e.x + LW + 12);
    placed.push({ x: e.x, row: near.length ? Math.max(...near.map((p) => p.row)) + 1 : 0, below: false, r: e.r });
  }
  for (const e of downs) {
    const near = placed.filter((p) => p.below && p.x < e.x && p.x >= e.x - LW - 12);
    placed.push({ x: e.x, row: near.length ? Math.max(...near.map((p) => p.row)) + 1 : 0, below: true, r: e.r });
  }
  const up = Math.max(0, ...placed.filter((p) => !p.below).map((p) => p.row));
  const down = Math.max(-1, ...placed.filter((p) => p.below).map((p) => p.row));
  const AX = 70 + up * STEP;
  const H = AX + 40 + (down + 1) * STEP + 10;
  const pct = (x: number) => `${((x / W) * 100).toFixed(2)}%`;
  const ticks = [1910, 1920, 1930, 1940, 1950, 1960, 1980, 2000, 2020].filter((y) => y >= start);
  return (
    <div className="ad-tl" style={{ height: H }} aria-hidden="true">
      <div className="ad-axis" style={{ top: AX }} />
      {ticks.map((y) => (
        <div key={y} className="ad-yr" style={{ left: pct(X(y)), top: AX + 10 }}>
          {y}
        </div>
      ))}
      {placed.map((p) => {
        const top = p.below ? AX + 34 + p.row * STEP : AX - 58 - p.row * STEP;
        return (
          <div key={p.r.date + p.r.text}>
            <div
              className="ad-tick"
              style={{ left: pct(p.x), top: p.below ? AX : top, height: p.below ? top - AX : AX - top }}
            />
            <div
              className={`ad-ev${p.below ? " fl" : ""}`}
              style={{ left: p.below ? `calc(${pct(p.x)} - ${LW}px)` : pct(p.x), top }}
            >
              <b>{p.r.date}</b>
              <span className="ad-evt">
                <Rich>{short(p.r.text)}</Rich>
              </span>
            </div>
            <div className="ad-dot" style={{ left: pct(p.x), top: AX - 4 }} />
          </div>
        );
      })}
    </div>
  );
}
