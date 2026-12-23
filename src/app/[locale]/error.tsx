"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

// Route-level error boundary. If any page in the app throws during render,
// React unmounts the subtree — without this, Next.js shows a bare
// "Application error" screen with no way to recover (every link dead).
// This gives the visitor a styled, escapable fallback instead.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Common");
  useEffect(() => {
    // Surface the real error in the console for debugging.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-parchment px-6 text-center">
      <h1 className="font-display text-3xl text-ink">{t("errorTitle")}</h1>
      <p className="max-w-md text-sm text-ink/60">
        {t("errorBody")}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={reset}
          className="rounded-full bg-sepia-700 px-4 py-2 text-sm font-medium text-parchment transition hover:bg-sepia-800"
        >
          {t("tryAgain")}
        </button>
        <Link
          href="/"
          className="rounded-full border border-sepia-300 px-4 py-2 text-sm text-sepia-800 transition hover:bg-sepia-100"
        >
          {t("backToMap")}
        </Link>
      </div>
    </main>
  );
}
