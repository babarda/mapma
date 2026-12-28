import { useLocale } from "next-intl";
import type { MutableRefObject } from "react";

import type { EngineLabel, View } from "../map3d/engine";

/** The whole city, from Anfa to Roches Noires, with the sea: both maps open on it. */
export const CITY: View = { x: -816, y: 708, az: 188, el: 46.2, dist: 9685 };

/** Names read from afar: position in metres, French, Arabic, English when it differs, distance from which they show. */
const PLACES: { at: [number, number]; fr: string; ar: string; en?: string; from: number; slot?: number; kind?: "sea" | "quarter" }[] = [
  { at: [728, 302], slot: 10, fr: "Quartier Art déco", ar: "حي الآرت ديكو", en: "Art Deco quarter", from: 2500, kind: "quarter" },
  { at: [-3300, 3300], fr: "Océan Atlantique", ar: "المحيط الأطلسي", en: "Atlantic Ocean", from: 2300, kind: "sea" },
  { at: [1500, 1750], fr: "Port", ar: "الميناء", from: 1500, kind: "sea" },
  { at: [-355, 912], fr: "Ancienne médina", ar: "المدينة القديمة", en: "Old medina", from: 1500 },
  { at: [-1474, 1745], fr: "Mosquée Hassan II", ar: "مسجد الحسن الثاني", en: "Hassan II Mosque", from: 1900 },
  { at: [2453, -278], fr: "Casa Voyageurs", ar: "الدار البيضاء المسافرين", from: 2600 },
  { at: [937, -1669], fr: "Habous", ar: "الحبوس", from: 1900 },
  { at: [-1873, -984], fr: "Maârif", ar: "المعاريف", from: 1900 },
  { at: [1921, 420], fr: "Roches Noires", ar: "الصخور السوداء", from: 2200 },
  { at: [-1310, -296], fr: "Gauthier", ar: "غوتيي", from: 1700 },
  { at: [-2352, 673], fr: "Bourgogne", ar: "بورغون", from: 2200 },
  { at: [-6295, -1258], fr: "Aïn Diab", ar: "عين الذئاب", from: 3500 },
  { at: [-4393, -384], fr: "Anfa", ar: "أنفا", from: 3000 },
  { at: [5521, -927], fr: "Hay Mohammadi", ar: "الحي المحمدي", from: 3500 },
  { at: [6900, 1200], fr: "Aïn Sebaâ", ar: "عين السبع", from: 3500 },
  { at: [-1215, -2096], fr: "Derb Ghallef", ar: "درب غلف", from: 2600 },
  { at: [1537, -2500], fr: "Mers Sultan", ar: "مرس السلطان", from: 2800 },
  { at: [-2052, -3723], fr: "L'Oasis", ar: "الوازيس", from: 3500 },
  { at: [-5749, -2464], fr: "Hay Hassani", ar: "الحي الحسني", from: 3500 },
  { at: [5204, -3938], fr: "Sidi Othmane", ar: "سيدي عثمان", from: 3500 },
  { at: [-4073, -3256], fr: "Casa Finance City", ar: "القطب المالي", from: 3500 },
];

type Els = MutableRefObject<Map<string, HTMLElement>>;

/** The quarter comes first, then the names in the order of the list. */
export const placeLabels = (els: Map<string, HTMLElement>): EngineLabel[] =>
  PLACES.flatMap((p, n) => {
    const el = els.get(`pl${n}`);
    return el ? [{ id: `pl${n}`, el, at: [p.at[0], p.at[1], p.kind === "sea" ? 0 : 25], prio: p.kind === "quarter" ? 98 : 9 - n / 10, from: p.from, stem: p.kind === "quarter", slot: p.slot }] : [];
  });

export function Places({ els, onQuarter }: { els: Els; onQuarter: () => void }) {
  const lang = useLocale() as "fr" | "en" | "ar";
  return (
    <>
      {PLACES.map((p, n) => {
        const name = (lang === "ar" ? p.ar : lang === "en" && p.en) || p.fr;
        const ref = (e: HTMLElement | null) => void (e ? els.current.set(`pl${n}`, e) : els.current.delete(`pl${n}`));
        return p.kind === "quarter" ? (
          <button key={n} type="button" tabIndex={-1} className="am-pl quarter" ref={ref} onClick={onQuarter}>
            {name}
          </button>
        ) : (
          <span key={n} className={p.kind ? "am-pl sea" : "am-pl"} ref={ref}>
            {name}
          </span>
        );
      })}
    </>
  );
}
