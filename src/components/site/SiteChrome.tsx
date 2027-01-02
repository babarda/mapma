import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import Logo from "@/components/Logo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { absoluteUrl, jsonLd, localePath, photoPath, yearText } from "@/lib/seo";
import type { Photo } from "@/lib/types";

// Shared header, breadcrumbs, photo grid and pager for the server pages
// (photo, city, decade, theme, subject, contributor).

export const NAV_ITEMS = [
  { href: "/", key: "map" },
  { href: "/cities", key: "cities" },
  { href: "/places", key: "places" },
  { href: "/decades", key: "decades" },
  { href: "/themes", key: "themes" },
  { href: "/topics", key: "topics" },
  { href: "/art-deco", key: "artDeco" },
  { href: "/personnages", key: "personnages" },
  { href: "/cartes", key: "cartes" },
  { href: "/contribute", key: "contribute" },
  { href: "/about", key: "about" },
] as const;

export async function SiteHeader({ locale, active }: { locale: string; active?: string }) {
  const t = await getTranslations({ locale, namespace: "Nav" });
  const tc = await getTranslations({ locale, namespace: "Common" });
  const th = await getTranslations({ locale, namespace: "Home" });
  const label = (k: string) => (k === "contribute" || k === "about" ? tc(k) : t(k));
  return (
    <header className="border-b border-sepia-200 bg-parchment">
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 pt-4 sm:px-6">
        <Link href="/" aria-label="MAPMA" className="min-w-0">
          <Logo size={26} tagline taglineText={th("tagline")} />
        </Link>
        <LanguageSwitcher />
      </div>
      <nav
        aria-label={t("browse")}
        className="mx-auto flex max-w-6xl gap-x-5 overflow-x-auto whitespace-nowrap px-4 py-3 text-sm sm:px-6"
      >
        {NAV_ITEMS.map((n) => (
          <Link
            key={n.key}
            href={n.href}
            aria-current={active === n.key ? "page" : undefined}
            className={
              active === n.key
                ? "font-medium text-ink underline decoration-sepia-400 underline-offset-4"
                : "text-sepia-700 hover:text-ink"
            }
          >
            {label(n.key)}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export interface Crumb {
  name: string;
  href?: string;
}

export function Breadcrumbs({ locale, items }: { locale: string; items: Crumb[] }) {
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      ...(c.href ? { item: absoluteUrl(locale, c.href) } : {}),
    })),
  };
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-xs text-sepia-600">
        <ol className="flex flex-wrap items-center gap-1">
          {items.map((c, i) => (
            <li key={`${c.name}-${i}`} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden>/</span>}
              {c.href ? (
                <Link href={c.href} className="hover:text-ink hover:underline">
                  {c.name}
                </Link>
              ) : (
                <span className="text-ink/70">{c.name}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd data={ld} />
    </>
  );
}

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
  );
}

export function PhotoGrid({ photos, eager = 0 }: { photos: Photo[]; eager?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((p, i) => {
        const y = yearText(p);
        return (
          <li key={p.id}>
            <Link
              href={photoPath(p)}
              prefetch={false}
              className="group flex h-full flex-col overflow-hidden rounded-lg border border-sepia-200 bg-white shadow-frame transition hover:border-sepia-400"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.thumbnailUrl}
                alt={`${p.title}${y ? `, ${y}` : ""}`}
                loading={i < eager ? "eager" : "lazy"}
                className="aspect-[4/3] w-full object-cover"
              />
              <span className="flex flex-1 flex-col px-3 py-2" lang="fr">
                <span className="line-clamp-2 font-display text-sm leading-snug text-ink">
                  {p.title}
                </span>
                <span className="mt-1 text-[11px] text-sepia-600">
                  {p.city}
                  {y ? ` · ${y}` : ""}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export async function Pager({
  locale,
  basePath,
  page,
  total,
}: {
  locale: string;
  basePath: string;
  page: number;
  total: number;
}) {
  if (total <= 1) return null;
  const t = await getTranslations({ locale, namespace: "Hub" });
  // Plain <a>, not the client router: on the static site ?page=N is served
  // by the Pages middleware, which a client-side RSC fetch would bypass.
  const href = (n: number) => localePath(locale, n === 1 ? basePath : `${basePath}?page=${n}`);
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-between text-sm">
      {page > 1 ? (
        <a href={href(page - 1)} rel="prev" className="text-sepia-700 hover:text-ink">
          {t("prev")}
        </a>
      ) : (
        <span />
      )}
      <span className="text-ink/60">{t("page", { page, total })}</span>
      {page < total ? (
        <a href={href(page + 1)} rel="next" className="text-sepia-700 hover:text-ink">
          {t("next")}
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Plain list of hub links with counts, used on index pages and side lists. */
export function HubList({
  items,
}: {
  items: { href: string; name: string; count: number }[];
}) {
  return (
    <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {items.map((h) => (
        <li key={h.href} className="flex items-baseline justify-between gap-3 border-b border-sepia-100 py-1.5">
          <Link href={h.href} className="text-ink hover:underline">
            {h.name}
          </Link>
          <span className="tabular-nums text-xs text-sepia-600">{h.count}</span>
        </li>
      ))}
    </ul>
  );
}

export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Nav" });
  const tc = await getTranslations({ locale, namespace: "Common" });
  const th = await getTranslations({ locale, namespace: "Home" });
  return (
    <footer className="mt-16 border-t border-sepia-200 bg-parchment">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <Logo size={22} tagline taglineText={th("tagline")} />
        </div>
        <nav aria-label={t("browse")} className="flex flex-wrap gap-x-5 gap-y-2 text-sepia-700">
          <Link href="/" className="hover:text-ink">{t("map")}</Link>
          <Link href="/cities" className="hover:text-ink">{t("cities")}</Link>
          <Link href="/places" className="hover:text-ink">{t("places")}</Link>
          <Link href="/decades" className="hover:text-ink">{t("decades")}</Link>
          <Link href="/themes" className="hover:text-ink">{t("themes")}</Link>
          <Link href="/topics" className="hover:text-ink">{t("topics")}</Link>
          <Link href="/art-deco" className="hover:text-ink">{t("artDeco")}</Link>
          <Link href="/personnages" className="hover:text-ink">{t("personnages")}</Link>
          <Link href="/cartes" className="hover:text-ink">{t("cartes")}</Link>
          <Link href="/metiers" className="hover:text-ink">{t("metiers")}</Link>
          <Link href="/photographes" className="hover:text-ink">{t("photographes")}</Link>
          <Link href="/collections" className="hover:text-ink">{t("collections")}</Link>
          <Link href="/rues" className="hover:text-ink">{t("rues")}</Link>
          <Link href="/personnes" className="hover:text-ink">{t("personnes")}</Link>
          <Link href="/contributors" className="hover:text-ink">{t("contributors")}</Link>
          <Link href="/contribute" className="hover:text-ink">{tc("contribute")}</Link>
          <Link href="/about" className="hover:text-ink">{tc("about")}</Link>
        </nav>
      </div>
    </footer>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>;
}
