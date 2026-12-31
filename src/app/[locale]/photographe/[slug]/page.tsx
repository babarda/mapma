import { HubDetail, hubDetailMetadata, hubStaticParams } from "@/components/site/hubPages";

// Static export: one HTML file per hub and locale, built from the archive.
export const dynamicParams = false;

export function generateStaticParams({ params }: { params: { locale: string } }) {
  return hubStaticParams("photographe", params?.locale);
}

type Props = { params: { locale: string; slug: string } };

export function generateMetadata({ params }: Props) {
  return hubDetailMetadata("photographe", params.locale, params.slug);
}

export default function Page({ params }: Props) {
  return <HubDetail kind="photographe" locale={params.locale} slug={params.slug} />;
}
