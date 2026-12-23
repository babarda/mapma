// Port of src/app/api/map-style/route.ts: MapTiler style with the disputed
// border layer and the Western Sahara label removed. Cached a day at the edge.
import type { Handler } from "../_lib/env";
import { json } from "../_lib/http";

const STYLE = "dataviz";
const OPENFREEMAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

interface StyleLayer {
  id?: string;
  type?: string;
  filter?: unknown;
  [k: string]: unknown;
}

// True when a layer renders a disputed boundary (Morocco / Western Sahara, etc.).
function isDisputedBoundary(layer: StyleLayer): boolean {
  const id = String(layer.id ?? "").toLowerCase();
  if (id.includes("disputed")) return true;
  const filter = JSON.stringify(layer.filter ?? "");
  return /"disputed",\s*1/.test(filter);
}

// Name variants MapTiler may use for the Western Sahara label.
const WESTERN_SAHARA_NAMES = [
  "Western Sahara",
  "Sahara occidental",
  "Sáhara Occidental",
  "Sahara Occidental",
  "الصحراء الغربية",
  "الصحراء",
];

const NAME_KEYS = ["name:latin", "name", "name:en", "name:fr", "name:es", "name:ar"];

// Legacy filter syntax on purpose: MapTiler filters are legacy, and a modern
// branch inside a legacy ["all", ...] is coerced to true.
function suppressWesternSaharaLabel(layer: StyleLayer): StyleLayer {
  if (layer.type !== "symbol") return layer;
  const exclusion: unknown = [
    "all",
    ...NAME_KEYS.map((k) => ["!in", k, ...WESTERN_SAHARA_NAMES]),
  ];
  const filter = layer.filter == null ? exclusion : ["all", layer.filter, exclusion];
  return { ...layer, filter };
}

export const onRequestGet: Handler = async ({ request, env, waitUntil }) => {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = new Request(new URL(request.url).origin + "/api/map-style", { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const key = env.NEXT_PUBLIC_MAPTILER_KEY;
  const upstream = key
    ? `https://api.maptiler.com/maps/${STYLE}/style.json?key=${key}`
    : OPENFREEMAP_STYLE;

  const res = await fetch(upstream);
  if (!res.ok) {
    return json({ error: `Upstream style fetch failed (${res.status})` }, { status: 502 });
  }

  const style = (await res.json()) as { layers?: StyleLayer[] };
  if (Array.isArray(style.layers)) {
    style.layers = style.layers
      .filter((l) => !isDisputedBoundary(l))
      .map(suppressWesternSaharaLabel);
  }

  const out = json(style, { headers: { "Cache-Control": "public, max-age=86400" } });
  if (cache) waitUntil(cache.put(cacheKey, out.clone()));
  return out;
};
