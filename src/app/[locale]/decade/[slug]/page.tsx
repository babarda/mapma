import { HubDetail, hubDetailMetadata, hubStaticParams } from "@/components/site/hubPages";

// Static export: one HTML file per hub and locale, built from the archive.
export const dynamicParams = false;

export function generateStaticParams({ params }: { params: { locale: string } }) {
  return hubStaticParams("decade", params?.locale);
}

type Props = { params: { locale: string; slug: string } };

export function generateMetadata({ params }: Props) {
  return hubDetailMetadata("decade", params.locale, params.slug);
}

export default function Page({ params }: Props) {
  return <HubDetail kind="decade" locale={params.locale} slug={params.slug} />;
}
