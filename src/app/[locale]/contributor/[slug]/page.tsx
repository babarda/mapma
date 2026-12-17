import { HubDetail, hubDetailMetadata } from "@/components/site/hubPages";

export const revalidate = 600;

type Props = { params: { locale: string; slug: string }; searchParams: { page?: string } };

export function generateMetadata({ params, searchParams }: Props) {
  return hubDetailMetadata("contributor", params.locale, params.slug, searchParams.page);
}

export default function Page({ params, searchParams }: Props) {
  return <HubDetail kind="contributor" locale={params.locale} slug={params.slug} pageParam={searchParams.page} />;
}
