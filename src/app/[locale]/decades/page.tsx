import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("decade", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="decade" locale={params.locale} />;
}
