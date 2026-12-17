# DECISIONS - MAPMA (append-only)

## 2026-09-05 Visitor analytics are first-party, inside the app
Rule: visitors are counted by MAPMA's own `/api/track` route into Supabase
`page_views`, and read on `/admin/analytics`. No Vercel Analytics, no
Cloudflare Web Analytics, no Plausible or Google Analytics script.
Why: the Cloudflare token on file only covers terranaza.com, no Supabase or
Vercel token exists, so every third-party option needed a dashboard click
from Badr, and Vercel Hobby caps events per month. First-party keeps the
data unlimited, cookie-free, and on his own admin page.

## 2026-09-05 A visitor is unique per day, sessions break after 30 minutes
Rule: visitor key = sha256(salt, UTC day, IP, user agent), first 20 hex.
Session entry = no view from that key in the previous 30 minutes.
Why: no cookie and no stored IP, so a person cannot be followed across days.
The dashboard footnote states this so the numbers are never misread.

## 2026-05-30 MAPMA stack: Vercel + MapTiler with keyless fallbacks (salvaged from memory)
Rule: stack = Next.js 14 App Router + TS + Tailwind + shadcn/ui, MapLibre + MapTiler (OpenFreeMap fallback), Gemini Flash vision, Cloudflare R2 storage, Supabase (Postgres + PostGIS + Auth), hosted on Vercel, $0 through MVP. Do not move hosting back to Cloudflare Pages (edge runtime + sharp friction) or swap providers without asking. Every service keeps a keyless fallback (flags in src/lib/env.ts). Durable lessons: use `gemini-2.5-flash` (2.0-flash has free-tier limit 0 on this project, 1.5 models retired); Zod `.default()` does not catch explicit null, use `.nullish().transform(...)`; the map style route `/api/map-style` strips MapTiler 'disputed' boundary layers so Morocco renders whole; when the dev preview contradicts its own state after many hot reloads, restart the dev server before chasing code; keys pasted in chat (Supabase service_role, R2, Gemini) must be rotated before public use, and the MapTiler key needs an HTTP-origin restriction.
Why: memories project_stack_decision and project_build_status (Downloads\MAPMA session).
