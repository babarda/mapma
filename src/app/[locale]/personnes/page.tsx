import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("personne", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="personne" locale={params.locale} />;
}
