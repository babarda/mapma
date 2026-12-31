// The public text gate. Author: Badr Abardazzou, 30 Dec 2026.
// Every text of the site speaks to the visitor. A working note, a doubt, an
// estimate or a remark to the team stops the publication here.
//   node scripts/check-public-text.mjs            texts, share cards, building page (before the build)
//   node scripts/check-public-text.mjs --pages out  the exported pages (after the build)
// build-static.mjs runs both. Photo texts come from the database and change
// between two publications: a doubtful one is listed as a warning, it never stops the rebuild.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.env.CHECK_ROOT ?? process.cwd();
const LOCALES = ["fr", "en", "ar"];
const bad = [];
const warn = [];

// Working language, never visitor language.
export const DRAFT = new RegExp(
  [
    "brouillon", "à (vérifier|confirmer|compléter|préciser)", "en attente de", "hypothèse", "non (documenté|identifié|retrouvé|daté|précisé)e?s?",
    "introuvable", "pas (été )?(re)?trouvé", "date inconnue", "légende (imprimée|d'origine|de la carte)", "(dans|selon|d'après) (les|un|le) commentaires?", "commentaires? (dit|rappelle|signale|précise)", "internautes?",
    "(la|cette) fiche", "(ce|le) dossier", "les sources? (ne|disponible|consult)", "aucune source", "probablement", "sans doute", "peut-être", "semble(nt)?",
    "(hauteurs?|tailles?|dimensions?|positions?|années?|dates?) (est |sont )?(estim|approx)", "estimation", "volumes? (estim|approx|simplifi|calcul)", "maquettes? (3D|numérique|simplifi)", "non mesuré", "page mise à jour",
    "\\bdraft\\b", "\\bTBC\\b", "\\bTODO\\b", "placeholder", "lorem ipsum", "to (check|verify|confirm)\\b", "unverified", "not (documented|identified)",
    "caption (says|reads)", "commenters?", "according to the (caption|comment)", "\\blikely\\b", "\\bprobably\\b", "(heights?|sizes?|dates?|positions?) (is |are )?(estimated|approximate)", "\\bestimated (heights?|sizes?|dates?)", "approximate heights?", "may have been",
    "Facebook group", "Blender", "Supabase", "\\bClaude (Code|AI|Opus)\\b", "generated (by|with)",
    "مسودة", "للتحقق", "غير مؤكد", "تقديري", "على الأرجح",
  ].map((s) => (/^[a-zà-ÿ(]/i.test(s) && !s.startsWith("\\b") ? `(?<![\\p{L}])${s}(?![\\p{L}])` : s)).join("|"),
  "iu",
);
const ARABIC = /[\u0600-\u06FF]/;
const FRENCH_ONLY = /(?<!\p{L})(les|des|une|dans|avec|bâtiments?|photographies anciennes)(?!\p{L})/iu;
const DASH = /\u2014/;
// A title or a share text tells the story of the place. How many buildings we wrote about, how they were modelled: our business.
const COUNT = /(?<![\p{L}\d])(dix|quarante|ten|forty|\d+|\{\w+\}|عشرة|عشر|أربعون|أربعين) (\p{L}+ )?(bâtiments|immeubles|buildings|landmarks|عمارة|عمارات|مبان|بناية)|modélisés?|modelled|articles? (in French|en français)|مقالات بالفرنسية/iu;

function* strings(o, skip, p = "") {
  if (typeof o === "string") yield [p, o];
  else if (Array.isArray(o)) for (const [i, v] of o.entries()) yield* strings(v, skip, `${p}/${i}`);
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!skip.has(k)) yield* strings(v, skip, `${p}/${k}`);
}
const around = (s, m) => s.slice(Math.max(0, m.index - 45), m.index + m[0].length + 45).replace(/\s+/g, " ");
const text = (where, s, list = bad) => {
  const m = DRAFT.exec(s);
  if (m) list.push(`${where}: working note "${m[0]}" in: ${around(s, m)}`);
  if (DASH.test(s)) list.push(`${where}: long dash`);
};
const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));

function sources() {
  // Interface texts. The admin and account screens are not public pages.
  const closed = new Set(["Admin", "Analytics", "Profile", "Auth", "Upload", "Account", "Comments"]);
  for (const l of LOCALES) for (const [p, s] of strings(json(`messages/${l}.json`), closed)) text(`messages/${l}${p}`, s);

  for (const l of LOCALES) for (const [p, s] of strings(json(`messages/${l}.json`), closed)) if (/(title|description|intro)$/i.test(p)) { const m = COUNT.exec(s); if (m) bad.push(`messages/${l}${p}: inventory "${m[0]}" in a title or share text`); }

  // Art deco pages: everything but the source and credit lists.
  const dir = "content/art-deco";
  const meta = new Set(["sources", "bibliography", "photo_credits", "credit", "file", "img", "u", "updated", "tags", "note", "images"]); // note is not shown, images: captions only, below
  for (const f of fs.readdirSync(path.join(root, dir)).filter((x) => x.endsWith(".json") && x !== "images.json")) {
    const d = json(`${dir}/${f}`);
    for (const [p, s] of strings(d, meta)) text(`${f}${p}`, s);
    for (const [n, m] of (Array.isArray(d.images) ? d.images : []).entries()) if (m.public && m.caption) text(`${f}/images/${n}/caption`, m.caption);
    // The time band holds 46 characters. Longer: the row needs its own `short`, a cut sentence reads as a mistake.
    (function rows(o, p) {
      if (Array.isArray(o)) return o.forEach((v, i) => rows(v, `${p}/${i}`));
      if (!o || typeof o !== "object") return;
      if (typeof o.short === "string" && o.short.length > 46) bad.push(`${f}${p}: "short" is ${o.short.length} characters, 46 at most`);
      if (/\/(chronology|dates|timeline)\/\d+$/.test(p) && /\b(1[89]|20)\d\d\b/.test(o.date ?? "") && typeof o.text === "string" && o.text.length > 46 && !o.short) bad.push(`${f}${p}: long date text without "short"`);
      for (const [k, v] of Object.entries(o)) rows(v, `${p}/${k}`);
    })(d, "");
  }

  // Personnages: every text a visitor reads (name, role, summary, facts, captions, dates). Credits, sources and the basis stay as printed.
  const pdir = "content/personnages";
  if (fs.existsSync(path.join(root, pdir))) {
    const pmeta = new Set(["sources", "credit", "basis", "img", "updated", "slug", "born", "died"]);
    for (const f of fs.readdirSync(path.join(root, pdir)).filter((x) => x.endsWith(".json"))) {
      const d = json(`${pdir}/${f}`);
      for (const [p, s] of strings(d, pmeta)) text(`${pdir}/${f}${p}`, s);
      for (const [n, ph] of (d.photos ?? []).entries()) {
        if (/coloris|colorized|colourised/i.test(ph.cap ?? "")) bad.push(`${pdir}/${f}/photos/${n}: "colorisé" in a caption reads as a modern colouring`);
        if (!fs.existsSync(path.join(root, `public/personnages/${ph.img}.webp`))) bad.push(`${pdir}/${f}/photos/${n}: missing public/personnages/${ph.img}.webp`);
        if (!(ph.credit?.who && ph.credit?.url && ph.credit?.licence)) bad.push(`${pdir}/${f}/photos/${n}: no credit`);
      }
    }
  }

  // One share card per building and language.
  for (const n of ["home", "art-deco", ...json(`${dir}/index.json`).buildings])
    for (const l of LOCALES) if (!fs.existsSync(path.join(root, `public/og/${n}-${l}.jpg`))) bad.push(`share card missing: public/og/${n}-${l}.jpg (node scripts/share_cards.mjs)`);

  // 3D lives in the maps only.
  const page = fs.readFileSync(path.join(root, "src/app/[locale]/art-deco/[slug]/page.tsx"), "utf8");
  if (/art-deco\/3d\/|ad-3d|MODELS/.test(page)) bad.push("building page: a 3D picture is back on it, 3D stays in the maps");

  // Maps: the hover card and the side panel of every building show a real photo, never the 3D render.
  const shots = json(`${dir}/map-photos.json`);
  for (const i of json(`${dir}/map.json`).items) {
    if (i.slug) continue;
    const s = shots[i.k];
    if (!s?.id && !s?.src) bad.push(`map: no real photo for ${i.k} ${i.name} (content/art-deco/map-photos.json)`);
    for (const f of [s?.src, s?.th, s?.tip]) if (f && !fs.existsSync(path.join(root, "public", f))) bad.push(`map: missing file public${f}`);
    if (s?.src && !(s.who && s.url && s.licence)) bad.push(`map: photo of ${i.k} has no credit`);
  }
  for (const f of ["shared.tsx", "Plan.tsx", "Volumes.tsx", "Years.tsx"]) {
    const c = fs.readFileSync(path.join(root, "src/components/artdeco/maps", f), "utf8");
    if (/art-deco\/map\/c\//.test(c)) bad.push(`map: ${f} shows the 3D render (/art-deco/map/c/) where a photo belongs`);
  }
}

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function pages(out) {
  const base = path.resolve(root, out);
  const closed = /^(admin|login|register|profile|auth|upload|404|500|_|hubpage)/;
  let n = 0;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "_next") walk(f); continue; }
      if (!e.name.endsWith(".html")) continue;
      const rel = path.relative(base, f).replace(/\\/g, "/");
      const locale = rel.startsWith("fr/") || rel === "fr.html" ? "fr" : rel.startsWith("ar/") || rel === "ar.html" ? "ar" : "en";
      const p = rel.replace(/^(fr|ar)\//, "");
      if (closed.test(p) || /^google/.test(p)) continue;
      const html = fs.readFileSync(f, "utf8");
      if (!html.includes('property="og:')) { if (/<title>/.test(html) && !/http-equiv="refresh"/i.test(html) && !/noindex/.test(html)) bad.push(`${rel}: no share text`); continue; }
      n++;
      // Archive pages carry names and words from the database: warnings only.
      const archive = /^(photo|place|contributor|topic|theme|city|decade)\//.test(p);
      const tag = (k) => decode((html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`)) ?? [])[1] ?? "");
      const title = decode((html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? "");
      const og = { title: tag("og:title"), description: tag("og:description"), image: tag("og:image"), locale: tag("og:url") };
      for (const [k, v] of [["title", title], ["og:title", og.title], ["og:description", og.description], ["og:image", og.image]])
        if (!v) (archive ? warn : bad).push(`${rel}: ${k} is empty`);
      for (const [k, v] of [["title", title], ["og:title", og.title], ["og:description", og.description]]) {
        text(`${rel} ${k}`, v, archive ? warn : bad);
        const m = archive ? null : COUNT.exec(v);
        if (m) bad.push(`${rel} ${k}: inventory "${m[0]}" in a share text`);
        if (!archive && v && locale === "ar" && !ARABIC.test(v)) bad.push(`${rel} ${k}: not in Arabic: ${v}`);
        if (!archive && v && locale !== "ar" && ARABIC.test(v)) bad.push(`${rel} ${k}: Arabic text on a ${locale} page`);
        if (!archive && v && locale === "en" && FRENCH_ONLY.test(v)) bad.push(`${rel} ${k}: French text on an English page: ${v}`);
      }
      const file = (og.image.match(/\/og\/[^?"]+/) ?? [])[0];
      if (file && !fs.existsSync(path.join(base, file))) bad.push(`${rel}: share picture ${file} does not exist`);
      if (file && !file.endsWith(`-${locale}.jpg`)) bad.push(`${rel}: share picture in another language: ${file}`);
      if (/^art-deco\/(?!map)/.test(p) && /art-deco\/3d\/|class="ad-3d/.test(html)) bad.push(`${rel}: 3D picture on a building page`);
    }
  })(base);
  if (n < 30) bad.push(`only ${n} pages found in ${out}: the export is not complete`);
  return n;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--pages");
  let n = "";
  if (i > 0) n = `${pages(process.argv[i + 1] ?? "out")} pages, `;
  else sources();
  for (const w of warn.slice(0, 40)) console.log(`WARN ${w}`);
  for (const b of bad) console.error(`STOP ${b}`);
  // On GitHub the reasons also go to the run page, readable without the log.
  if (process.env.GITHUB_ACTIONS && bad.length) console.log(`::error title=Public text check::${bad.length} to fix%0A${bad.slice(0, 25).join("%0A")}`);
  console.log(`public text check: ${n}${bad.length} to fix, ${warn.length} warnings`);
  process.exit(bad.length ? 1 : 0);
}
