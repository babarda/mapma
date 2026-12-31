// Fills the facet columns of every photo row (migration 0007).
// Author: Badr Abardazzou, 2026-12-31.
//
// Runs in the deploy workflow before the static build, so a card published
// after today gets its facets on the next deploy. It writes only rows whose
// facets changed, never touches status or updated_at, and drops the R2 archive
// snapshot when it wrote anything, so the build reads the new values.
//
//   node scripts/facets/fill.mjs [--dry] [--env <file>] [--report <file>]

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { createHash, createHmac } from "node:crypto";
import sharp from "sharp";
import { computeFacets, unlistedCreditCounts, orientationOf, TRADE_BY_SLUG, PERSON_BY_SLUG } from "./lib.mjs";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const NO_MEASURE = args.includes("--no-measure");
const argVal = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const envFile = argVal("--env");
const reportFile = argVal("--report") ?? path.join("build", "facets_report.json");

if (envFile && existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const SB = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) {
  console.log("facets: no Supabase service credentials, nothing filled");
  process.exit(0);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const COLS = "id,title,description,tags,source,status,city,street,street_old,image_url,kind,orientation,photographer,publisher,collection,people,trades,facet_basis,facet_hints";

async function readAll() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${SB}/rest/v1/photos?select=${COLS}&order=id.asc`, {
      headers: { ...H, Range: `${from}-${from + 999}`, "Range-Unit": "items" },
    });
    if (!res.ok) throw new Error(`read ${res.status} ${await res.text()}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

async function pool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: n }, async () => {
    while (i < items.length) {
      const k = i++;
      await fn(items[k], k);
    }
  });
  await Promise.all(workers);
}

// Only the archive's own image hosts are fetched: a row cannot send this job elsewhere.
const IMAGE_HOSTS = new Set(["img.mapma.org", "pub-7f195e701c984df1887ef33cdd66bf71.r2.dev"]);
try {
  if (process.env.R2_PUBLIC_URL) IMAGE_HOSTS.add(new URL(process.env.R2_PUBLIC_URL).host);
} catch {
  /* no extra host */
}
const MAX_BYTES = 25 * 1024 * 1024;

function allowed(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && IMAGE_HOSTS.has(u.host);
  } catch {
    return false;
  }
}

async function readCapped(res, cap) {
  const len = Number(res.headers.get("content-length") || 0);
  if (len > cap) throw new Error("too big");
  const reader = res.body.getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      await reader.cancel();
      throw new Error("too big");
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

async function measure(url) {
  if (!allowed(url)) return null;
  for (const range of ["bytes=0-131071", null]) {
    try {
      const res = await fetch(url, {
        headers: range ? { Range: range } : {},
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok && res.status !== 206) continue;
      const m = await sharp(await readCapped(res, range ? 256 * 1024 : MAX_BYTES)).metadata();
      if (!m.width || !m.height) continue;
      const swap = m.orientation && m.orientation >= 5;
      return swap ? [m.height, m.width] : [m.width, m.height];
    } catch {
      /* try the whole file next */
    }
  }
  return null;
}

// Postgres stores jsonb with its own key order, so compare with sorted keys.
const canon = (v) =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, canon(v[k])]))
      : v ?? null;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

const t0 = Date.now();
const rows = await readAll();
const unlisted = unlistedCreditCounts(rows);

// orientation: measured once per image URL
const toMeasure = NO_MEASURE ? [] : rows.filter(
  (r) => r.image_url && (r.facet_basis?.orientation_of !== r.image_url || !r.orientation) &&
    !(Array.isArray(r.facet_basis?.manual) && r.facet_basis.manual.includes("orientation")),
);
const measured = new Map();
let measureFail = 0;
await pool(toMeasure, 12, async (r) => {
  const wh = await measure(r.image_url);
  if (wh) measured.set(r.id, wh);
  else measureFail++;
});

const changes = [];
for (const r of rows) {
  const { values, basis } = computeFacets(r, unlisted);
  let orientation = r.orientation;
  const wh = measured.get(r.id);
  if (wh) {
    orientation = orientationOf(wh[0], wh[1]);
    basis.orientation_of = r.image_url;
    basis.orientation_wh = wh;
  }
  values.orientation = orientation;
  const patch = {};
  for (const k of ["kind", "orientation", "photographer", "publisher", "collection", "people", "trades", "street", "street_old"]) {
    if (!same(values[k], r[k])) patch[k] = values[k];
  }
  if (!same(basis, r.facet_basis)) patch.facet_basis = basis;
  r._next = { ...r, ...values, facet_basis: basis };
  if (Object.keys(patch).length) changes.push({ id: r.id, patch });
}

let written = 0;
let writeFail = 0;
if (!DRY) {
  const now = new Date().toISOString();
  await pool(changes, 8, async (c) => {
    const res = await fetch(`${SB}/rest/v1/photos?id=eq.${c.id}`, {
      method: "PATCH",
      headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ ...c.patch, facets_at: now }),
    });
    if (res.ok) written++;
    else {
      writeFail++;
      if (writeFail <= 5) console.log(`facets: write ${c.id} ${res.status} ${await res.text()}`);
    }
  });
  if (written > 0) await dropSnapshot();
}

// Deletes the R2 archive snapshot with a signed S3 request (AWS signature v4),
// so the script needs no SDK.
async function dropSnapshot() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    console.log("facets: no R2 credentials, archive snapshot left in place (6 h expiry)");
    return;
  }
  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const key = `/${R2_BUCKET}/archive/verified-photos.json`;
  const amzDate = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const payload = createHash("sha256").update("").digest("hex");
  const signed = "host;x-amz-content-sha256;x-amz-date";
  const canonical = ["DELETE", key, "", `host:${host}`, `x-amz-content-sha256:${payload}`, `x-amz-date:${amzDate}`, "", signed, payload].join("\n");
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, createHash("sha256").update(canonical).digest("hex")].join("\n");
  const hmac = (k, d) => createHmac("sha256", k).update(d).digest();
  let k = hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, day);
  for (const part of ["auto", "s3", "aws4_request"]) k = hmac(k, part);
  const sig = createHmac("sha256", k).update(toSign).digest("hex");
  try {
    const res = await fetch(`https://${host}${key}`, {
      method: "DELETE",
      headers: {
        "x-amz-date": amzDate,
        "x-amz-content-sha256": payload,
        Authorization: `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signed}, Signature=${sig}`,
      },
    });
    console.log(res.ok ? "facets: archive snapshot dropped" : `facets: snapshot drop failed ${res.status} ${(await res.text()).slice(0, 200)}`);
  } catch (e) {
    console.log(`facets: snapshot drop failed ${e.message}`);
  }
}

// report: photos per facet value, for all rows and for the public ones
const report = { at: new Date().toISOString(), dry: DRY, rows: rows.length, changed: changes.length, written, writeFail, measured: measured.size, measureFail, facets: {}, leads: {} };
const count = (field, value, pub) => {
  if (!value) return;
  const f = (report.facets[field] ??= {});
  const c = (f[value] ??= { all: 0, public: 0 });
  c.all++;
  if (pub) c.public++;
};
for (const r of rows) {
  const n = r._next;
  const pub = r.status === "verified";
  count("kind", n.kind, pub);
  count("orientation", n.orientation, pub);
  count("photographer", n.photographer, pub);
  count("publisher", n.publisher, pub);
  count("collection", n.collection, pub);
  count("street", n.street, pub);
  for (const t of n.trades ?? []) count("trades", t, pub);
  for (const p of n.people ?? []) count("people", p, pub);
  for (const l of n.facet_basis.leads ?? []) {
    const key = `${l.field}: ${l.value} (${l.why})`;
    report.leads[key] = (report.leads[key] ?? 0) + 1;
  }
}
report.summary = Object.fromEntries(
  Object.entries(report.facets).map(([k, v]) => [
    k,
    {
      values: Object.keys(v).length,
      photos: rows.filter((r) => {
        const x = r._next[k];
        return Array.isArray(x) ? x.length : !!x;
      }).length,
      publicPhotos: rows.filter((r) => {
        const x = r._next[k];
        return r.status === "verified" && (Array.isArray(x) ? x.length : !!x);
      }).length,
    },
  ]),
);
for (const k of Object.keys(report.facets.trades ?? {})) if (!TRADE_BY_SLUG.has(k)) report.facets.trades[k].unknown = true;
for (const k of Object.keys(report.facets.people ?? {})) if (!PERSON_BY_SLUG.has(k)) report.facets.people[k].unknown = true;
mkdirSync(path.dirname(reportFile), { recursive: true });
writeFileSync(reportFile, JSON.stringify(report, null, 2));
console.log(
  `facets: ${rows.length} rows, ${changes.length} to change, ${written} written, ${writeFail} failed, ` +
    `${measured.size} measured, ${measureFail} unmeasured, ${((Date.now() - t0) / 1000).toFixed(0)} s${DRY ? " (dry run)" : ""}`,
);
console.log(JSON.stringify(report.summary));
