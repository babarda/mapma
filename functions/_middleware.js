// Cloudflare Pages middleware for the static MAPMA site. It reproduces what
// the next-intl middleware and the Next server did on Vercel, so every URL,
// redirect and header stays as before:
//   - www.mapma.org/<page> -> 301 to mapma.org/<page>. Files and /api stay on both hosts.
//   - /en/... -> 307 to the unprefixed English URL; trailing slash -> 308.
//   - unprefixed page + NEXT_LOCALE cookie or Accept-Language fr/ar -> 307 to /fr or /ar.
//   - NEXT_LOCALE cookie set to the locale of the page served (1 year, lax).
//   - Link header with the hreflang alternates of the page.
//   - /<hub>/<slug>?page=N served from the prebuilt /hubpage/<hub>/<slug>/N page.
//   - /photo/<old slug> -> 308 to the current slug (8-hex id prefix map).
//   - /photo/<slug> of a photo newer than the build -> 302 to the map, opened on it.
// API routes (/api/*) and static files pass straight through.

import { hasVerifiedPrefix } from "./_lib/db";

const LOCALES = ["en", "fr", "ar"];
const HUBS = new Set(["city", "decade", "theme", "topic", "contributor", "metier", "photographe", "personne", "collection", "rue", "format", "type"]);
const WWW_HOST = "www.mapma.org";
const SITE_ORIGIN = "https://mapma.org";
const COOKIE = "NEXT_LOCALE";
const COOKIE_ATTR = "Path=/; Max-Age=31536000; SameSite=lax";

let slugMap = null;

function cookieLocale(request) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)NEXT_LOCALE=([^;]+)/);
  return m && LOCALES.includes(m[1]) ? m[1] : null;
}

function acceptLocale(request) {
  const raw = request.headers.get("accept-language");
  if (!raw) return null;
  const list = raw
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((x) => x.lang && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const x of list) if (LOCALES.includes(x.lang)) return x.lang;
  return null;
}

function split(pathname) {
  const seg = pathname.split("/")[1];
  if (seg === "fr" || seg === "ar") return { locale: seg, rest: pathname.slice(3) || "/" };
  return { locale: "en", rest: pathname };
}

function localized(locale, rest) {
  if (locale === "en") return rest;
  return rest === "/" ? `/${locale}` : `/${locale}${rest}`;
}

function linkHeader(origin, rest) {
  const u = (l) => `${origin}${localized(l, rest)}`;
  return [
    `<${u("en")}>; rel="alternate"; hreflang="en"`,
    `<${u("fr")}>; rel="alternate"; hreflang="fr"`,
    `<${u("ar")}>; rel="alternate"; hreflang="ar"`,
    `<${u("en")}>; rel="alternate"; hreflang="x-default"`,
  ].join(", ");
}

function redirect(location, status, cookie) {
  // "//host" and "/\\host" would leave the site: keep one leading slash.
  const h = new Headers({ location: location.replace(/^[/\\]+/, "/") });
  if (cookie) h.append("set-cookie", `${COOKIE}=${cookie}; ${COOKIE_ATTR}`);
  return new Response(null, { status, headers: h });
}

function decorate(response, { origin, rest, locale, cookie }) {
  const res = new Response(response.body, response);
  res.headers.set("link", linkHeader(origin, rest));
  if (cookie !== locale) res.headers.append("set-cookie", `${COOKIE}=${locale}; ${COOKIE_ATTR}`);
  return res;
}

async function photoRedirect(env, request, locale, rest) {
  const m = rest.match(/^\/photo\/([^/]+)$/);
  if (!m) return null;
  const pm = decodeURIComponent(m[1]).match(/([0-9a-f]{8})$/i);
  if (!pm) return null;
  if (!slugMap) {
    try {
      const r = await env.ASSETS.fetch(new URL("/_meta/photo-slugs.json", request.url));
      slugMap = r.ok ? await r.json() : {};
    } catch {
      slugMap = {};
    }
  }
  const prefix = pm[1].toLowerCase();
  const slug = slugMap[prefix];
  if (slug) {
    return slug === decodeURIComponent(m[1])
      ? null
      : { to: localized(locale, `/photo/${slug}`), status: 308 };
  }
  // Published after the last build: no page yet, the map shows it.
  try {
    if (await hasVerifiedPrefix(env, prefix)) {
      return { to: `${localized(locale, "/")}?photo=${prefix}`, status: 302 };
    }
  } catch {
    /* database unreachable: keep the 404 */
  }
  return null;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // API, Next assets, metadata files and anything with an extension: untouched.
  if (
    path.startsWith("/api/") ||
    path === "/api" ||
    path.startsWith("/_next/") ||
    path.startsWith("/_meta/") ||
    /\.[a-z0-9]+$/i.test(path) ||
    /\/(?:opengraph|twitter)-image$/.test(path)
  ) {
    return next();
  }
  if (request.method !== "GET" && request.method !== "HEAD") return next();

  // One public address: every page on www goes to the same page on mapma.org.
  if (url.hostname === WWW_HOST) {
    return new Response(null, {
      status: 301,
      headers: { location: `${SITE_ORIGIN}${path}${url.search}` },
    });
  }

  // Trailing slash -> 308 without it (Next default).
  if (path.length > 1 && path.endsWith("/")) {
    return redirect(path.replace(/\/+$/, "") + url.search, 308);
  }

  // Internal page path, never public.
  if (/^\/(?:fr\/|ar\/)?hubpage(?:\/|$)/.test(path)) return next();

  const cookie = cookieLocale(request);

  // /en and /en/... -> unprefixed.
  if (path === "/en" || path.startsWith("/en/")) {
    const rest = path.slice(3) || "/";
    return redirect(rest + url.search, 307, "en");
  }

  const { locale, rest } = split(path);
  const origin = url.origin;

  // Unprefixed path: the remembered or browser language wins (next-intl
  // localeDetection). No cookie and no fr/ar preference: English.
  if (locale === "en") {
    const wanted = cookie || acceptLocale(request) || "en";
    if (wanted !== "en") {
      return redirect(localized(wanted, rest) + url.search, 307, cookie ? null : wanted);
    }
  }

  // Hub pages 2..N.
  const hub = rest.match(/^\/([a-z]+)\/([^/]+)$/);
  const pageN = Number(url.searchParams.get("page"));
  if (hub && HUBS.has(hub[1]) && Number.isInteger(pageN) && pageN >= 2) {
    const target = localized(locale, `/hubpage/${hub[1]}/${hub[2]}/${pageN}`);
    const r = await env.ASSETS.fetch(new URL(target, request.url));
    if (r.ok) return decorate(r, { origin, rest, locale, cookie });
  }

  let res = await next();
  if (res.status === 404) {
    const to = await photoRedirect(env, request, locale, rest);
    if (to) return redirect(to.status === 308 ? to.to + url.search : to.to, to.status);
  }
  return decorate(res, { origin, rest, locale, cookie });
}
