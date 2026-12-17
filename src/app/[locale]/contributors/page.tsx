import { HubIndex, hubIndexMetadata } from "@/components/site/hubPages";

export const revalidate = 600;

export function generateMetadata({ params }: { params: { locale: string } }) {
  return hubIndexMetadata("contributor", params.locale);
}

export default function Page({ params }: { params: { locale: string } }) {
  return <HubIndex kind="contributor" locale={params.locale} />;
}
