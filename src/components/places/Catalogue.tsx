"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { PLACE_KINDS, fold, hasWords, type PlaceKind, type PlaceRef } from "@/lib/placeTypes";
import { slugify } from "@/lib/seo";

interface Item extends PlaceRef {
  kind: PlaceKind;
  city: string;
  th: string;
  q: string;
}
type Sort = "count" | "name" | "old";

/** Search, filters and order of the catalogue, all kept in the address. */
export default function Catalogue({ items }: { items: Item[] }) {
  const t = useTranslations("Place");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState<Sort>("count");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") ?? "");
    const k = sp.get("kind") ?? "";
    if ((PLACE_KINDS as readonly string[]).includes(k)) setKind(k);
    const c = sp.get("city") ?? "";
    if (items.some((i) => slugify(i.city) === c)) setCity(c);
    const s = sp.get("sort");
    if (s === "name" || s === "old") setSort(s);
    setReady(true);
  }, [items]);

  // Back from a place, the same list is on screen.
  useEffect(() => {
    if (!ready) return;
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (kind) sp.set("kind", kind);
    if (city) sp.set("city", city);
    if (sort !== "count") sp.set("sort", sort);
    const s = sp.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (s ? `?${s}` : ""));
  }, [ready, q, kind, city, sort]);

  const base = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    return items.filter((i) => !words.length || hasWords(i.q, words));
  }, [items, q]);
  const shown = useMemo(() => {
    const l = base.filter((i) => (!kind || i.kind === kind) && (!city || slugify(i.city) === city));
    if (sort === "name") l.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "old") l.sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999) || b.n - a.n);
    return l;
  }, [base, kind, city, sort]);

  // Each choice says how many places it leads to.
  const kinds = PLACE_KINDS.map((k) => ({
    v: k as string,
    label: t(`kinds_${k}`),
    n: base.filter((i) => i.kind === k && (!city || slugify(i.city) === city)).length,
  })).filter((o) => o.n || o.v === kind);
  const cities = useMemo(() => {
    const m = new Map<string, { v: string; label: string; n: number }>();
    for (const i of base) {
      const v = slugify(i.city);
      const o = m.get(v) ?? { v, label: i.city, n: 0 };
      if (!kind || i.kind === kind) o.n++;
      m.set(v, o);
    }
    return [...m.values()].filter((o) => o.n || o.v === city).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [base, kind, city]);

  const box = "h-11 w-full rounded border border-sepia-300 bg-white px-3 text-base text-ink outline-none focus:border-ink";
  return (
    <>
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]"
      >
        <label className="relative col-span-2 sm:col-span-3 lg:col-span-1">
          <span className="mb-1 block text-xs text-sepia-700">{t("search")}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchHint")} className={`${box} ps-10`} />
          <Search className="pointer-events-none absolute bottom-3 start-3 h-5 w-5 text-sepia-600" aria-hidden />
        </label>
        <Choice label={t("kind")} all={t("allKinds")} value={kind} set={setKind} options={kinds} className={box} />
        <Choice label={t("city")} all={t("allCities")} value={city} set={setCity} options={cities} className={box} />
        <label className="col-span-2 sm:col-span-1">
          <span className="mb-1 block text-xs text-sepia-700">{t("sort")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={box}>
            <option value="count">{t("sortCount")}</option>
            <option value="old">{t("sortOld")}</option>
            <option value="name">{t("sortName")}</option>
          </select>
        </label>
      </form>
      <p role="status" className="mt-4 text-sm text-sepia-700">
        {shown.length ? t("found", { count: shown.length }) : t("none")}
      </p>

      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4">
        {shown.map((i, n) => (
          <li key={i.slug} style={{ contentVisibility: "auto", containIntrinsicSize: "auto 270px" }}>
            <Link href={`/place/${i.slug}`} prefetch={false} className="group block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={i.th}
                alt=""
                loading={n < 8 ? "eager" : "lazy"}
                className="aspect-[4/3] w-full rounded bg-sepia-100 object-cover transition-opacity group-hover:opacity-90"
              />
              <span className="mt-2 block font-display text-lg leading-snug text-ink group-hover:underline">{i.name}</span>
              <span className="mt-0.5 block text-sm text-sepia-700">
                {t(`kind_${i.kind}`)}{locale === "ar" ? "، " : ", "}{i.city}
              </span>
              <span className="block text-sm tabular-nums text-sepia-700">
                {t("count", { count: i.n })}
                {i.from != null && (i.from === i.to ? `, ${i.from}` : `, ${t("range", { from: i.from, to: i.to ?? "" })}`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Choice({
  label,
  all,
  value,
  set,
  options,
  className,
}: {
  label: string;
  all: string;
  value: string;
  set: (v: string) => void;
  options: { v: string; label: string; n: number }[];
  className: string;
}) {
  return (
    <label>
      <span className="mb-1 block text-xs text-sepia-700">{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)} className={className}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.label} ({o.n})
          </option>
        ))}
      </select>
    </label>
  );
}
