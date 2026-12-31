import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("type", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="type" locale={params.locale} />;
}
