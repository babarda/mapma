import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import "@/components/artdeco/art-deco.css";
import "./maps.css";
import { artDecoFonts } from "@/components/artdeco/fonts";
import { Breadcrumbs, JsonLd, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Link } from "@/i18n/navigation";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";
import { VIEWS, type ViewKey } from "./views";

const viewOf = (key: ViewKey) => VIEWS.find((v) => v.key === key)!;

export async function mapMetadata(locale: string, key: ViewKey): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "ArtMap" });
  const v = viewOf(key);
  const title = `${t(`${key}Title`)} | MAPMA`;
  const description = t(`${key}Description`);
  const images = [{ url: `/art-deco/map/${v.img}-og.jpg?v=3`, width: 1200, height: 630 }];
  return {
    title: { absolute: title },
    description,
    alternates: alternatesFor(locale, v.href),
    openGraph: { type: "website", siteName: "MAPMA", url: absoluteUrl(locale, v.href), title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

/** Header, trail, the three views, then the map of the page. */
export async function MapPage({ locale, view, children }: { locale: string; view: ViewKey; children: React.ReactNode }) {
  const t = await getTranslations({ locale, namespace: "ArtMap" });
  const tn = await getTranslations({ locale, namespace: "Nav" });
  const v = viewOf(view);
  return (
    <div className={`ad am-page ${artDecoFonts}`}>
      <SiteHeader locale={locale} active="artDeco" />
      <main>
        <div className="am-bar">
          <Breadcrumbs
            locale={locale}
            items={[{ name: tn("map"), href: "/" }, { name: tn("artDeco"), href: "/art-deco" }, { name: t(view) }]}
          />
          <nav className="am-sw" aria-label={t("views")}>
            {VIEWS.map((x) => (
              <Link key={x.key} href={x.href} aria-current={x.key === view ? "page" : undefined}>
                {t(x.key)}
              </Link>
            ))}
          </nav>
        </div>
        {children}
      </main>
      <SiteFooter locale={locale} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Map",
          name: t(`${view}Title`),
          description: t(`${view}Description`),
          inLanguage: locale,
          url: absoluteUrl(locale, v.href),
          image: `${SITE_URL}/art-deco/map/${v.img}-og.jpg?v=3`,
          isPartOf: { "@type": "CollectionPage", url: absoluteUrl(locale, "/art-deco") },
        }}
      />
    </div>
  );
}
