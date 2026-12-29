import type { Metadata } from "next";
import { Playfair_Display, Inter, Noto_Naskh_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";

import "../globals.css";
import Tracker from "@/components/analytics/Tracker";
import { routing } from "@/i18n/routing";
import { shareMeta } from "@/lib/share";

const display = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

// Arabic-capable face for RTL rendering (the Latin display/body fonts don't
// cover Arabic glyphs). Applied via CSS when dir="rtl", see globals.css.
const arabic = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  variable: "--font-arabic",
  display: "swap",
});

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string };
}): Promise<Metadata> {
  if (!(routing.locales as readonly string[]).includes(locale)) return {};
  const t = await getTranslations({ locale, namespace: "Home" });
  const title = t("metaTitle");
  const description = t("metaDescription");
  return {
    metadataBase: new URL("https://mapma.org"),
    title: { default: title, template: "%s | MAPMA" },
    description,
    ...shareMeta({ locale, path: "/", title, description }),
  };
}

// Pre-render all three locales at build time.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params: { locale },
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  if (!(routing.locales as readonly string[]).includes(locale)) notFound();
  // Enable static rendering for this locale.
  setRequestLocale(locale);

  // Pass the catalog explicitly so Client Components (e.g. ExploreClient) can
  // resolve translations; without this they render raw message keys.
  const messages = await getMessages();
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${display.variable} ${body.variable} ${arabic.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
        <Tracker />
      </body>
    </html>
  );
}
