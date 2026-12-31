// Export of the street-name dictionary for the facet filler.
// Author: Badr Abardazzou, 2026-12-31.
//
// The dictionary (old street names read on dated city plans, placed by
// position on today's OpenStreetMap) lives in the photo pipeline, outside the
// repository. The deploy job cannot read it, so this script writes the entries
// the filler may use to content/facets/streets.json:
//   status CHECKED, pin_ok, a current name, and one street of today only.
//
// Usage: node scripts/facets/export_streets.mjs <path to street_dictionary.json>

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const src = process.argv[2];
if (!src) {
  console.error("usage: export_streets.mjs <street_dictionary.json>");
  process.exit(2);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "..", "content", "facets", "streets.json");

const all = JSON.parse(readFileSync(src, "utf8"));
const keep = all
  .filter(
    (e) =>
      e.status === "CHECKED" &&
      e.pin_ok === true &&
      typeof e.current_name === "string" &&
      e.current_name.trim() &&
      !e.current_name.includes(" / "),
  )
  .map((e) => ({
    city: e.city,
    kind: e.kind,
    old_name: e.old_name,
    generic_printed: !!e.generic_printed,
    current_name: e.current_name.trim(),
  }))
  .sort((a, b) => (a.city + a.old_name).localeCompare(b.city + b.old_name));

writeFileSync(
  out,
  JSON.stringify(
    {
      _about:
        "Checked entries of the street-name dictionary (photo_pipeline/mapma_batch/research/street_names). Written by scripts/facets/export_streets.mjs, never by hand.",
      streets: keep,
    },
    null,
    1,
  ) + "\n",
);
console.log(`${keep.length} of ${all.length} entries written to ${out}`);
