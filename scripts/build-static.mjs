// npm run build:static
// Builds the public site as static HTML into out/ for Cloudflare Pages.
// 1. Sets aside what a static export cannot hold (Next middleware, API route
//    handlers: those run as Pages Functions under functions/), builds with
//    STATIC_EXPORT=1, then puts them back, even on failure.
// 2. Moves the English pages from out/en/ to the root, so English keeps its
//    unprefixed URLs (/cities, /photo/...), as next-intl "as-needed" did.
// 3. Drops the .txt router files of the photo and large hub pages: the free
//    Pages plan takes 20,000 files. A click on those loads the page in full.
// 4. Writes out/_meta/photo-slugs.json (8-hex id -> current slug) for the
//    photo redirect in functions/_middleware.js.
// Before and after the build, check-public-text.mjs reads what visitors read:
// a working note, a missing share card or a 3D picture on a building page stops it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const checkText = (...args) => {
  const r = spawnSync(process.execPath, [path.join(root, "scripts/check-public-text.mjs"), ...args], { stdio: "inherit" });
  if (r.status !== 0) process.exit(5);
};
checkText();
const aside = path.join(root, ".static-aside");
const moves = [
  ["src/middleware.ts", "middleware.ts"],
  ["src/app/api", "api"],
];

function move(from, to) {
  if (fs.existsSync(from)) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  }
}

if (fs.existsSync(aside)) {
  // A previous run died mid-way: restore first.
  for (const [src, name] of moves) if (!fs.existsSync(path.join(root, src))) move(path.join(aside, name), path.join(root, src));
}
fs.mkdirSync(aside, { recursive: true });
for (const [src, name] of moves) move(path.join(root, src), path.join(aside, name));

let status = 1;
try {
  fs.rmSync(path.join(root, "out"), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], {
    stdio: "inherit",
    env: {
      ...process.env,
      STATIC_EXPORT: "1",
      NEXT_TELEMETRY_DISABLED: "1",
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require ${JSON.stringify(path.join(root, "scripts/readlink-shim.cjs"))}`.trim(),
    },
  });
  status = r.status ?? 1;
} finally {
  for (const [src, name] of moves) move(path.join(aside, name), path.join(root, src));
  fs.rmSync(aside, { recursive: true, force: true });
}
if (status !== 0) process.exit(status);

const out = path.join(root, "out");
if (!fs.existsSync(path.join(out, "en"))) {
  console.error("static export missing out/en: build did not export");
  process.exit(4);
}
const en = path.join(out, "en");

// English to the root. en.html is the English home page.
function mergeInto(srcDir, dstDir) {
  for (const e of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, e.name);
    const d = path.join(dstDir, e.name);
    if (e.isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      mergeInto(s, d);
    } else {
      if (fs.existsSync(d)) throw new Error(`English page collides with ${d}`);
      fs.renameSync(s, d);
    }
  }
}
// The share cards keep their /en/ URL (the page heads point at
// /en/opengraph-image and /en/twitter-image): keep a copy there.
const keepEn = ["opengraph-image", "twitter-image"].filter((f) => fs.existsSync(path.join(en, f)));
const keepTmp = path.join(root, ".static-en-cards");
fs.mkdirSync(keepTmp, { recursive: true });
for (const f of keepEn) fs.copyFileSync(path.join(en, f), path.join(keepTmp, f));
mergeInto(en, out);
fs.rmSync(en, { recursive: true, force: true });
fs.mkdirSync(en, { recursive: true });
for (const f of keepEn) fs.renameSync(path.join(keepTmp, f), path.join(en, f));
fs.rmSync(keepTmp, { recursive: true, force: true });
for (const [s, d] of [["en.html", "index.html"], ["en.txt", "index.txt"]]) {
  const sp = path.join(out, s);
  if (fs.existsSync(sp)) {
    fs.rmSync(path.join(out, d), { force: true });
    fs.renameSync(sp, path.join(out, d));
  }
}

// Photo pages and the large hub families: keep the HTML, drop the router
// payload next to it. Without it the client router loads the page in full.
// The hub families joined on 1 Jan 2027: with the facet hubs and their
// pages 2..N (hubpage/) the export reached 22,649 files.
const LEAN = ["photo", "hubpage", "topic", "place", "photographe", "city", "contributor"];
let dropped = 0;
function drop(d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = e.name;
    if (e.isDirectory()) { drop(path.join(d, f)); continue; }
    if (!f.endsWith(".txt") || !fs.existsSync(path.join(d, `${f.slice(0, -4)}.html`))) continue;
    fs.rmSync(path.join(d, f));
    dropped++;
  }
}
for (const dir of LEAN) for (const loc of ["", "fr", "ar"]) drop(path.join(out, loc, dir));
console.log(`photo and hub pages: ${dropped} .txt files dropped`);

// Photo slug map from the exported English photo pages.
const slugs = {};
const photoDir = path.join(out, "photo");
if (fs.existsSync(photoDir)) {
  for (const f of fs.readdirSync(photoDir)) {
    if (!f.endsWith(".html")) continue;
    const slug = f.slice(0, -5);
    const m = slug.match(/([0-9a-f]{8})$/i);
    if (m) slugs[m[1].toLowerCase()] = slug;
  }
}
fs.mkdirSync(path.join(out, "_meta"), { recursive: true });
fs.writeFileSync(path.join(out, "_meta", "photo-slugs.json"), JSON.stringify(slugs));

// Count files (Cloudflare Pages free plan: 20,000 per deploy).
let n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : n++;
})(out);
console.log(`static export ready: ${n} files in out/, ${Object.keys(slugs).length} photo pages`);
if (n > 20000) {
  console.error("over the 20,000 file limit of a Pages deploy");
  process.exit(3);
}

checkText("--pages", "out");
