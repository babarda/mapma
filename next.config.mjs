import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// STATIC_EXPORT=1 (npm run build:static): every public page is written as
// plain HTML into out/ for Cloudflare Pages. The locale redirect, the ?page=N
// hub pages and the photo slug redirects move to functions/_middleware.js.
const isStatic = process.env.STATIC_EXPORT === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(isStatic ? { output: "export", trailingSlash: false } : {}),
  // Two workers: one per core filled the laptop memory (23 processes, 4 GB) on 23 Dec.
  ...(isStatic ? { experimental: { cpus: 2 } } : {}),
  // No symlink resolution in the static build: the build folder may sit on a
  // drive without symlink support (exFAT), where readlink fails.
  ...(isStatic
    ? {
        webpack: (config) => {
          config.resolve.symlinks = false;
          config.snapshot = { ...(config.snapshot || {}), managedPaths: [], immutablePaths: [] };
          return config;
        },
      }
    : {}),
  images: {
    unoptimized: isStatic,
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "images.unsplash.com" },
      // Cloudflare R2 public bucket
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "img.mapma.org" },
    ],
  },
};

export default withNextIntl(nextConfig);
