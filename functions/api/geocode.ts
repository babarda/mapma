// Port of src/app/api/geocode/route.ts: MapTiler forward geocoding, Morocco.
import type { Handler } from "../_lib/env";
import { json } from "../_lib/http";

interface GeoResult {
  name: string;
  lng: number;
  lat: number;
  bbox?: [number, number, number, number];
}

export const onRequestGet: Handler = async ({ request, env }) => {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2) return json({ results: [] });

  const key = env.NEXT_PUBLIC_MAPTILER_KEY;
  if (!key) return json({ results: [] });

  const url =
    `https://api.maptiler.com/geocoding/${encodeURIComponent(q)}.json` +
    `?key=${key}&country=ma&autocomplete=true&limit=6&language=en`;

  try {
    const res = await fetch(url);
    if (!res.ok) return json({ results: [] });
    const data = (await res.json()) as {
      features?: Array<{
        place_name?: string;
        text?: string;
        center?: [number, number];
        bbox?: [number, number, number, number];
      }>;
    };
    const results: GeoResult[] = (data.features ?? [])
      .map((f) => ({
        name: f.place_name ?? f.text ?? "",
        lng: f.center?.[0] ?? NaN,
        lat: f.center?.[1] ?? NaN,
        bbox: f.bbox,
      }))
      .filter((r) => Number.isFinite(r.lng) && Number.isFinite(r.lat));
    return json({ results });
  } catch {
    return json({ results: [] });
  }
};
