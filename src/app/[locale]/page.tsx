import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import ExploreClient from "@/components/explore/ExploreClient";
import { JsonLd } from "@/components/site/SiteChrome";
import { getArchive } from "@/lib/archive";
import { SITE_URL, absoluteUrl, alternatesFor } from "@/lib/seo";

// The map IS the homepage. The verified archive comes from the shared
// 10-minute cache (lib/archive), the same read as every hub and photo page.
export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "Home" });
  return {
    description: t("metaDescription"),
    alternates: alternatesFor(locale, "/"),
  };
}

export default async function HomePage({ params: { locale } }: { params: { locale: string } }) {
  const photos = await getArchive();
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "MAPMA",
      alternateName: "Morocco's Photographic Memory",
      url: absoluteUrl(locale, "/"),
      inLanguage: locale,
      potentialAction: {
        "@type": "SearchAction",
        target: `${absoluteUrl(locale, "/")}?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "MAPMA",
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
      founder: [
        { "@type": "Person", name: "Badr Abardazzou" },
        { "@type": "Person", name: "Hubert Zalmata" },
      ],
    },
  ];
  // The archive read can be a few hours older than the page: ask from 12 h back.
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  return (
    <>
      <JsonLd data={ld} />
      <ExploreClient photos={photos} since={since} />
    </>
  );
}
