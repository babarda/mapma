import { getIndex } from "@/lib/archive";
import { getBuildings } from "@/lib/artDeco";
import { getPlaces } from "@/lib/places";
import { SITE_URL } from "@/lib/seo";

// llms.txt: a plain summary of MAPMA for AI answer engines, built from the
// live archive so every number is the current one.
export const dynamic = "force-static";

export async function GET() {
  const idx = await getIndex();
  const places = (await getPlaces()).list;
  const years = idx.photos.map((p) => p.year).filter((y): y is number => y != null);
  const from = years.length ? Math.min(...years) : "?";
  const to = years.length ? Math.max(...years) : "?";
  const link = (path: string) => `${SITE_URL}${path}`;

  const lines: string[] = [
    "# MAPMA, Morocco's Photographic Memory",
    "",
    `> MAPMA (mapma.org) is a collaborative archive of historical photographs of Morocco. Each photograph is dated, credited to its source and placed on an interactive map. The archive holds ${idx.photos.length} verified photographs, dated ${from} to ${to}, in ${idx.cities.length} cities and towns with their own page. Pages exist in English, French (/fr) and Arabic (/ar). Photo titles and descriptions are written in French.`,
    "",
    "Founded by Badr Abardazzou and Hubert Zalmata. Photographs come from contributors and collections, credited on each photo page.",
    "",
    "## Browse",
    `- [Interactive map](${link("/")}): every photograph on a map of Morocco, filters by city, year, theme and subject`,
    `- [Cities and towns](${link("/cities")})`,
    `- [Buildings and places](${link("/places")}): ${places.length} buildings, streets, squares and quarters, each with all its photographs from oldest to newest`,
    `- [Decades](${link("/decades")})`,
    `- [Themes](${link("/themes")})`,
    `- [Places and subjects](${link("/topics")}): streets, squares, buildings`,
    `- [Contributors](${link("/contributors")})`,
    `- [About MAPMA](${link("/about")})`,
    `- [How to contribute](${link("/contribute")})`,
    "",
    "## Art deco buildings of Casablanca (articles in French)",
    `- [Casablanca Art déco](${link("/art-deco")}): the section`,
    `- [3D map of the district](${link("/art-deco/carte")}): 40 buildings`,
    `- [Walking plan](${link("/art-deco/plan")}): three walks, cinemas, hotels, listed buildings`,
    `- [Casablanca from 1915 to 1955](${link("/art-deco/temps")}): the dated buildings, year by year`,
    ...getBuildings().map((b) => `- [${b.name}](${link(`/art-deco/${b.slug}`)}): ${b.architect}, ${b.years}. ${b.summary}`),
    "",
    "## Cities",
    ...idx.cities.map((h) => `- [${h.name}](${link(`/city/${h.slug}`)}): ${h.photos.length} photographs, ${h.from} to ${h.to}`),
    "",
    "## Decades",
    ...idx.decades.map((h) => `- [${h.name}s](${link(`/decade/${h.slug}`)}): ${h.photos.length} photographs`),
    "",
    "## Buildings and places, all photographs by date",
    ...places.map((h) => `- [${h.fr}, ${h.city}](${link(`/place/${h.slug}`)}): ${h.photos.length} photographs${h.from ? `, ${h.from} to ${h.to}` : ""}`),
    "",
    "## Most photographed places and subjects",
    ...idx.topics.filter((h) => !idx.topicSameAs.has(h.slug)).slice(0, 60).map((h) => `- [${h.name}](${link(`/topic/${h.slug}`)}): ${h.photos.length} photographs, ${h.from} to ${h.to}`),
    "",
    "## Optional",
    `- [Sitemap](${link("/sitemap.xml")}): every photo page`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
