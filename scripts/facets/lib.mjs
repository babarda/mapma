// Facet normaliser of mapma.org (rule 31 Dec 2026, everything interlinked).
// Author: Badr Abardazzou, 2026-12-31.
//
// One place turns what a photo row already says (title, printed caption,
// description, tags, source credit, reader hints) into the facet columns of
// migration 0007: kind, photographer, publisher, trades, people. Orientation is
// measured from the image itself in fill.mjs.
//
// Historian rule: a lead is not a fact. A value is filled only from a strong
// text (title, printed caption, the curated description of a verified archive
// photo) or from a tag that the description confirms. Anything weaker is kept
// as a lead in facet_basis.leads and the column stays empty.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const VOCAB = JSON.parse(
  readFileSync(path.join(here, "..", "..", "content", "facets", "vocab.json"), "utf8"),
);

/** Lower case, accents off, every non letter or digit becomes one space. */
export function fold(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function slugify(s) {
  return fold(s).replace(/ /g, "-");
}

const BLOCKERS = new Set(VOCAB.blockers.map(fold));
const LOOKBACK = 4;

function compile(entries, key) {
  const forms = [];
  for (const e of entries) {
    for (const f of e.forms) forms.push({ toks: fold(f).split(" "), id: e[key] });
  }
  forms.sort((a, b) => b.toks.length - a.toks.length);
  return forms;
}
const TRADE_FORMS = compile(VOCAB.trades, "slug");
const PEOPLE_FORMS = compile(VOCAB.people, "slug");
export const TRADE_BY_SLUG = new Map(VOCAB.trades.map((t) => [t.slug, t]));
export const PERSON_BY_SLUG = new Map(VOCAB.people.map((p) => [p.slug, p]));
const COLLECTIONS = VOCAB.collections ?? [];

/** A series or collection name printed on the card, as one whole phrase. */
export function findCollection(texts) {
  for (const t of texts) {
    if (typeof t !== "string" || !t) continue;
    const f = ` ${fold(t)} `;
    for (const c of COLLECTIONS) if (c.forms.some((form) => f.includes(` ${form} `))) return c;
  }
  return null;
}

/**
 * Finds vocabulary values in a text. The text is cut at punctuation first, so
 * a blocker ("rue", "caserne", "statue") only reaches words of its own clause.
 * A match is dropped when a blocker sits up to 4 words before it: "Rue des
 * Zouaves" names a street, "Lycée Lyautey" a school.
 */
export function findTerms(text, forms) {
  const out = new Set();
  const clauses = String(text ?? "").split(/[,.;:!?()\[\]\n\r«»"/|]+/);
  for (const clause of clauses) {
    const toks = fold(clause).split(" ").filter(Boolean);
    const used = new Array(toks.length).fill(false);
    for (let i = 0; i < toks.length; i++) {
      if (used[i]) continue;
      for (const f of forms) {
        const n = f.toks.length;
        if (i + n > toks.length) continue;
        let ok = true;
        for (let k = 0; k < n; k++) {
          if (toks[i + k] !== f.toks[k] || used[i + k]) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        for (let k = 0; k < n; k++) used[i + k] = true;
        let blocked = i > 0 && /^\d+(e|eme|er|ere)$/.test(toks[i - 1]); // "4e Zouaves" names a unit or a street
        for (let b = Math.max(0, i - LOOKBACK); b < i; b++) {
          if (BLOCKERS.has(toks[b])) blocked = true;
        }
        if (!blocked) out.add(f.id);
        break;
      }
    }
  }
  return out;
}

export const findTrades = (t) => findTerms(t, TRADE_FORMS);
export const findPeople = (t) => findTerms(t, PEOPLE_FORMS);

// ---------------------------------------------------------------------------
// Credits: photographer and publisher
// ---------------------------------------------------------------------------
const CREDIT_BY_FORM = new Map();
for (const c of VOCAB.credits) for (const f of c.forms) CREDIT_BY_FORM.set(fold(f), c);
const SKIP = new Set(VOCAB.credit_skip.map(fold));
// A whole tag equal to one of these short forms proves nothing ("Albert" is a
// first name, "CAP" a cape): only longer forms are read from tags.
const TAG_FORM_MIN = 6;

const CITY_TAIL = /\b(a )?(casablanca|rabat|fez|fes|alger|tanger|tangier|marrakech|marrakesh|mazagan|meknes|oujda|paris|macon|gibraltar|mogador|safi|kenitra|port lyautey|tetouan|larache|nancy|lyon|meissen)$/;
const NOISE = /\b(phot|photo|photographe|edit|editeur|edition|editions|ed|imp|imprimeur|cliche|cl)\b/g;

/** "E. LIMANTON, Casablanca" and "Bouhsira, edit.-photo - Fez" keep only the name. */
export function cleanCreditName(raw) {
  let t = String(raw ?? "").replace(/\(.*?\)/g, " ").split(/,| - | \u2013 /)[0];
  t = t.replace(/\b(phot|photo|edit|editeur|edition|editions|ed|imp|cliche)\.?(-photo)?\b\.?/gi, " ");
  t = t.replace(/\b(é|e)dit\.?(-photo)?/gi, " ").replace(/\s+/g, " ").trim();
  return t.replace(/^[^\p{L}]+|[^\p{L}\p{N}.]+$/gu, "").trim();
}

export function creditKey(raw) {
  return fold(cleanCreditName(raw)).replace(NOISE, " ").replace(/\s+/g, " ").trim().replace(CITY_TAIL, "").trim();
}

export function creditFor(text) {
  const f = fold(text);
  return CREDIT_BY_FORM.get(f) ?? CREDIT_BY_FORM.get(f.replace(/^(phot|photo|edit|edition|editions|ed) /, "")) ??
    CREDIT_BY_FORM.get(creditKey(text)) ?? null;
}

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** A spelling one or two letters away from a known credit is a misread or a variant: unsure, so empty. */
export function nearKnownCredit(key) {
  if (key.length < 6) return null;
  for (const [form, c] of CREDIT_BY_FORM) {
    const tol = key.length >= 10 ? 3 : 2;
    if (form.length >= 6 && Math.abs(form.length - key.length) <= tol && editDistance(form, key) <= tol) return c;
  }
  return null;
}

function isSkipped(folded) {
  if (!folded || folded.length < 3) return true;
  if (SKIP.has(folded)) return true;
  if (/^(coll|collection|fonds|archives?|service|centre|musee|bibliotheque|mediatheque|ministere|carte postale|cp)\b/.test(folded)) return true;
  if (/^(le maroc|villes du maroc|maroc)\b/.test(folded)) return true;
  if (/\b(anonyme|inconnu|unknown|collection|archives)\b/.test(folded)) return true;
  if (/^\d+$/.test(folded)) return true;
  return false;
}

/**
 * Reads the source credit. "X, via Y": X is the author credit, Y the holder.
 * Without "via", the source names a contributor or a holder, and only a
 * segment found in the credit vocabulary counts (a book credit such as
 * "Jean Robichez, Maroc central, Arthaud, 1946").
 */
export function parseSource(source) {
  const s = String(source ?? "").trim();
  const res = { known: [], unlisted: null, holder: null };
  if (!s) return res;
  const via = s.match(/^(.*?),?\s+via\s+(.+)$/i);
  const creditPart = via ? via[1] : s;
  res.holder = via ? via[2].trim() : null;
  const segs = creditPart.split(",").map((x) => x.replace(/\(.*?\)/g, "").trim()).filter(Boolean);
  segs.forEach((seg, i) => {
    const c = creditFor(seg);
    if (c) {
      if (!res.known.includes(c)) res.known.push(c);
      return;
    }
    if (via && i === 0 && !isSkipped(fold(seg)) && !/\d{4}/.test(seg)) res.unlisted = seg;
  });
  return res;
}

export function isPostcard(row) {
  const tags = (row.tags ?? []).map(fold);
  if (tags.includes("carte postale")) return true;
  if (/cpa|carte postale|cartes postales/i.test(row.source ?? "")) return true;
  if (row.facet_hints && Object.keys(row.facet_hints).length) return true;
  return false;
}

/**
 * Credits that are not in the vocabulary: a name read by the postcard reader
 * becomes a value only when the same spelling comes back on 3 cards or more
 * (one misread card never opens a page). Names credited by an archive holder
 * are taken as printed.
 */
export function unlistedCreditCounts(rows) {
  const counts = new Map();
  const add = (raw) => {
    const name = cleanCreditName(raw);
    const f = creditKey(raw);
    if (!f || isSkipped(fold(raw)) || isSkipped(f) || creditFor(raw)) return;
    const c = counts.get(f) ?? { n: 0, spellings: new Map() };
    c.n++;
    c.spellings.set(name.trim(), (c.spellings.get(name.trim()) ?? 0) + 1);
    counts.set(f, c);
  };
  for (const r of rows) {
    const p = parseSource(r.source);
    if (p.unlisted) add(p.unlisted);
    const h = r.facet_hints ?? {};
    for (const k of ["photographer", "publisher"]) {
      const v = cleanHintCredit(h[k]);
      if (v && !(p.unlisted && creditKey(p.unlisted) === creditKey(v))) add(v);
    }
  }
  return counts;
}

function cleanHintCredit(v) {
  if (!v || typeof v !== "string") return null;
  const t = v.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  if (!t || /^(none|null|unknown|n\/a|illisible|inconnu)$/i.test(t)) return null;
  if (t.length > 60) return null;
  return t;
}

function bestSpelling(entry) {
  return [...entry.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

function isArchiveHolder(holder) {
  return holder && !/cpa|brocart/i.test(holder);
}

// ---------------------------------------------------------------------------
// One row
// ---------------------------------------------------------------------------
// ---- streets (migration 0010) ----------------------------------------------
// content/facets/streets.json = checked entries of the street-name dictionary
// (export_streets.mjs). Missing file: the filler keeps what the rows hold.
const STREETS_F = path.join(here, "..", "..", "content", "facets", "streets.json");
export const STREETS = existsSync(STREETS_F) ? JSON.parse(readFileSync(STREETS_F, "utf8")).streets : null;

const S_STOP = new Set("rue boulevard bd avenue av place square calle avenida paseo plaza de du des del la le les los las l d el al et y a au aux the of".split(" "));
const S_LINK = "(?:de|du|des|del|la|le|les|los|las|l|d|el|al)";
const STREET_FAMILY = { rue: "rue", boulevard: "boulevard|bd", bd: "boulevard|bd", avenue: "avenue|av", av: "avenue|av", route: "route", calle: "calle|rue", avenida: "avenida|avenue|av", paseo: "paseo" };
const PLACE_WORDS = new Set(["place", "pl", "square", "rond", "parc", "jardin", "plaza"]);
const ENDERS = "a|au|aux|en|vers|et|avec|pendant|lors|dans|pres|devant|sous|sur|pour|depuis|vu|vue|entre|ou|un|une|le|la|les|l|cote|angle|coin";

/** fold() plus the ordinal rule of the dictionary: 4eme, 4 eme, 4me become 4e. */
function sfold(s) {
  return fold(s).replace(/(\d) ?(?:e|eme|me|o)\b/g, "$1e");
}
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Regex for one dictionary name, with the match rule of cp_place.dict_pin:
 * the printed generic word must be the one of the plan (Rue, Boulevard,
 * Avenue, Route), a street never matches a place text and the reverse, a name
 * printed without a generic matches only after a street word. */
function streetPattern(name, kind, genericPrinted) {
  const words = sfold(name).split(" ");
  const keyw = words.filter((w) => !S_STOP.has(w));
  if (keyw.join(" ").length < 4) return null;
  const g = words.find((w) => STREET_FAMILY[w] || PLACE_WORDS.has(w));
  let gen;
  if (g && STREET_FAMILY[g]) {
    if (kind !== "street") return null;
    gen = genericPrinted ? STREET_FAMILY[g] : "rue|boulevard|bd|avenue|av|route|calle|avenida|paseo";
  } else if (g && PLACE_WORDS.has(g)) {
    if (kind !== "place") return null;
    gen = "place|pl|square|rond point|parc|jardin|plaza";
  } else if (kind === "street") {
    gen = "rue|boulevard|bd|avenue|av|route|calle|avenida|paseo";
  } else {
    return null; // a place printed without its word cannot be told from prose
  }
  const body = keyw.map(esc).join(`(?: ${S_LINK})* `);
  return new RegExp(`(?:^| )(${gen})(?: ${S_LINK})* ${body}(?= (?:${ENDERS})(?: |$)|$)`);
}

const STREET_RULES = (STREETS ?? []).flatMap((e) => {
  const city = sfold(e.city);
  const rules = [];
  const o = streetPattern(e.old_name, e.kind, e.generic_printed);
  // An old name printed without its street word gets the word read on the card ("de la Liberte" -> "Rue de la Liberte").
  const bare = !sfold(e.old_name).split(" ").some((w) => STREET_FAMILY[w] || PLACE_WORDS.has(w));
  if (o) rules.push({ city, re: o, street: e.current_name, old: sfold(e.old_name) !== sfold(e.current_name) ? e.old_name : null, bare });
  const c = streetPattern(e.current_name, e.kind, true);
  if (c) rules.push({ city, re: c, street: e.current_name, old: null });
  return rules;
});

const GEN_WORD = { rue: "Rue", boulevard: "Boulevard", bd: "Boulevard", avenue: "Avenue", av: "Avenue", route: "Route", place: "Place", pl: "Place", square: "Square", parc: "Parc", jardin: "Jardin", "rond point": "Rond-point", calle: "Calle", avenida: "Avenida", paseo: "Paseo", plaza: "Plaza" };
const SEG = /[,.;:()\[\]«»"!?\n]| - /;

/** First dictionary street named in the texts, same city. Returns null or {street, old, where}. */
export function findStreet(row, texts) {
  if (!STREET_RULES.length) return null;
  const city = sfold(row.city);
  if (!city) return null;
  const cityWords = city.split(" ");
  const rules = STREET_RULES.filter((r) => r.city === city);
  if (!rules.length) return null;
  for (const [where, list] of texts) {
    for (const t of list) {
      for (const raw of String(t ?? "").split(SEG)) {
        // the city name after a street ("Boulevard de la Gare Casablanca") ends the name too
        let seg = sfold(raw);
        for (const w of cityWords) seg = seg.replace(new RegExp(` ${esc(w)}\\b.*$`), "");
        if (!seg) continue;
        for (const r of rules) {
          const m = r.re.exec(seg);
          if (!m) continue;
          const old = r.old && r.bare ? `${GEN_WORD[m[1]] ?? m[1]} ${r.old}` : r.old;
          return { street: r.street, old: old && sfold(old) !== sfold(r.street) ? old : null, where };
        }
      }
    }
  }
  return null;
}

/**
 * Computes the facet columns of one row. `unlisted` comes from
 * unlistedCreditCounts over every row. Fields listed in facet_basis.manual
 * keep their stored value.
 */
export function computeFacets(row, unlisted) {
  const basis = { v: 1 };
  const leads = [];
  const hints = row.facet_hints ?? {};
  const postcard = isPostcard(row);
  const verifiedArchive = row.status === "verified" && !/cpa|brocart/i.test(row.source ?? "");

  // kind
  const isPlan = (row.tags ?? []).some((t) => fold(t) === "plan");
  const kind = isPlan ? "plan" : postcard ? "carte-postale" : "photographie";
  basis.kind = isPlan ? "tag Plan" : postcard ? "tag, source or card reading" : "default";

  // credits
  let photographer = null;
  let publisher = null;
  const src = parseSource(row.source);
  for (const c of src.known) {
    if (c.role === "photographe" && !photographer) {
      photographer = c.name;
      basis.photographer = "source";
    }
    if (c.role === "editeur" && !publisher) {
      publisher = c.name;
      basis.publisher = "source";
    }
  }
  const hintPhot = cleanHintCredit(hints.photographer);
  const hintPub = cleanHintCredit(hints.publisher);
  // A credit outside the vocabulary: taken as printed from an archive holder,
  // from the card reader only when 3 cards agree and it is not a near miss of
  // a known name. Anything else is a lead.
  const judge = (raw, fromArchive) => {
    const key = creditKey(raw);
    if (!key || isSkipped(key) || isSkipped(fold(raw))) return { skip: true };
    const near = nearKnownCredit(key);
    if (near) return { lead: `close to ${near.name}` };
    if (fromArchive) return { name: cleanCreditName(raw) };
    const entry = unlisted.get(key);
    if (entry && entry.n >= 3) return { name: bestSpelling(entry) };
    return { lead: "read on fewer than 3 cards" };
  };
  const setCredit = (role, name, why) => {
    if (role === "photographer" && !photographer) { photographer = name; basis.photographer = why; }
    if (role === "publisher" && !publisher) { publisher = name; basis.publisher = why; }
  };
  if (src.unlisted) {
    const j = judge(src.unlisted, isArchiveHolder(src.holder));
    const role = hintPub && creditKey(hintPub) === creditKey(src.unlisted) ? "publisher" : "photographer";
    if (j.name) setCredit(role, j.name, "source");
    else if (j.lead) leads.push({ field: "credit", value: src.unlisted, why: j.lead });
  }
  for (const [hint, col] of [[hintPhot, "photographer"], [hintPub, "publisher"]]) {
    if (!hint) continue;
    if (src.unlisted && creditKey(src.unlisted) === creditKey(hint)) continue;
    const known = creditFor(hint);
    if (known) {
      setCredit(known.role === "editeur" ? "publisher" : "photographer", known.name, "card");
      continue;
    }
    const j = judge(hint, false);
    if (j.name) setCredit(col, j.name, "card");
    else if (j.lead) leads.push({ field: col, value: hint, why: j.lead });
  }
  if (postcard && !publisher) {
    for (const t of row.tags ?? []) {
      const f = fold(t);
      if (f.length < TAG_FORM_MIN) continue;
      const c = CREDIT_BY_FORM.get(f);
      if (c && c.role === "editeur") { publisher = c.name; basis.publisher = "tag"; break; }
    }
  }
  if (photographer && publisher && fold(photographer) === fold(publisher)) photographer = null;

  // collection or series: printed text only (card reading, source, whole tags)
  const coll = findCollection([hints.publisher, hints.printed_caption, hints.photographer, row.source, ...(row.tags ?? [])]);
  const collection = coll ? coll.name : null;
  if (coll) basis.collection = "printed on the card or in the source";

  // trades and people
  const strong = [row.title, hints.printed_caption].filter(Boolean).join(". ");
  // Only the first two sentences of a description say what the picture shows;
  // the rest is context ("the jetty later named after Lyautey").
  const desc = (row.description ?? "").split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
  const tagText = [...(row.tags ?? []), hints.people_type, hints.people_named]
    .flat()
    .filter((x) => typeof x === "string")
    .join(". ");
  const pick = (finder, field) => {
    const s = finder(strong);
    const d = finder(desc);
    const t = finder(tagText);
    const out = new Map();
    for (const v of s) out.set(v, "title or printed caption");
    for (const v of d) {
      if (out.has(v)) continue;
      if (verifiedArchive) out.set(v, "description");
      else if (t.has(v)) out.set(v, "tag and description");
      else leads.push({ field, value: v, why: "description only" });
    }
    for (const v of t) if (!out.has(v) && !d.has(v)) leads.push({ field, value: v, why: "tag only" });
    return out;
  };
  const tradeMap = pick(findTrades, "trades");
  const peopleMap = pick(findPeople, "people");
  basis.trades = Object.fromEntries(tradeMap);
  basis.people = Object.fromEntries(peopleMap);

  const out = {
    kind,
    photographer,
    publisher,
    collection,
    trades: [...tradeMap.keys()].sort(),
    people: [...peopleMap.keys()].sort(),
    street: null,
    street_old: null,
  };
  if (STREETS === null) {
    out.street = row.street ?? null;
    out.street_old = row.street_old ?? null;
  } else {
    const strong = [
      ["title", [row.title]],
      ["printed caption", [hints.printed_caption]],
      ["tag", row.tags ?? []],
    ];
    let hit = findStreet(row, strong);
    // Descriptions carry background prose (an address of the school, the
    // street of a hotel seen far off): a street read there is a lead only.
    if (!hit) {
      const d = findStreet(row, [["description", [row.description]]]);
      if (d) leads.push({ field: "street", value: d.street, why: "description only" });
    }
    if (hit) {
      out.street = hit.street;
      out.street_old = hit.old;
      basis.street = hit.where;
    }
  }

  // hand corrections win
  const prev = row.facet_basis ?? {};
  const manual = Array.isArray(prev.manual) ? prev.manual : [];
  for (const f of manual) if (f in out) out[f] = row[f];
  if (manual.length) basis.manual = manual;
  if (leads.length) basis.leads = leads;
  // orientation is measured by fill.mjs; keep its record
  for (const k of ["orientation_of", "orientation_wh"]) if (prev[k] !== undefined) basis[k] = prev[k];
  return { values: out, basis };
}

export function orientationOf(w, h) {
  if (!w || !h) return null;
  const r = w / h;
  if (Math.abs(r - 1) <= 0.03) return "carre";
  return r > 1 ? "paysage" : "portrait";
}
