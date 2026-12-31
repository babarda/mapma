import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("format", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="format" locale={params.locale} />;
}
