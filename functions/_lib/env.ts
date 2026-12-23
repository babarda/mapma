// Environment of the MAPMA Pages Functions. Names match the Vercel project so
// one set of values serves both. Secrets are set with `wrangler pages secret
// put`; plain values sit in wrangler.toml [vars]. See
// review/cf_move_2026-12-22/API_PORT.md for the full list.
export interface Env {
  /** R2 bucket mapma-images (binding in wrangler.toml). */
  IMAGES?: R2BucketLike;
  /** Public base of the bucket, no trailing slash (pub-...r2.dev). */
  R2_PUBLIC_URL?: string;

  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;

  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;

  NEXT_PUBLIC_MAPTILER_KEY?: string;

  /** Salt of the daily visitor hash. Unset on Vercel, so the default holds. */
  ANALYTICS_SALT?: string;

  /** Fine-grained PAT with Contents read/write on the repo; optional. */
  GITHUB_DISPATCH_TOKEN?: string;
  /** owner/name of the repo that rebuilds the static pages. */
  GITHUB_REPO?: string;
}

export const hasSupabase = (env: Env) =>
  Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export const hasSupabaseAdmin = (env: Env) =>
  Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

export type Handler<P extends string = string> = PagesHandler<Env, P>;
