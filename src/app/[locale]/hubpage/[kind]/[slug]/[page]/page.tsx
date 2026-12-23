import { HubDetail, hubDetailMetadata, hubPageStaticParams, type HubKind } from "@/components/site/hubPages";

// Pages 2..N of every hub, prebuilt as static HTML. Visitors never see this
// path: functions/_middleware.js serves it for /<hub>/<slug>?page=N, so the
// public URL, canonical and pager links keep the ?page=N form.
export const dynamicParams = false;

export function generateStaticParams() {
  return hubPageStaticParams();
}

type Props = { params: { locale: string; kind: HubKind; slug: string; page: string } };

export function generateMetadata({ params }: Props) {
  return hubDetailMetadata(params.kind, params.locale, params.slug, params.page);
}

export default function Page({ params }: Props) {
  return <HubDetail kind={params.kind} locale={params.locale} slug={params.slug} pageParam={params.page} />;
}
