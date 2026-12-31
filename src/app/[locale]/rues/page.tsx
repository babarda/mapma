import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("rue", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="rue" locale={params.locale} />;
}
