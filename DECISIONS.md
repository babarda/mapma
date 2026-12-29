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

## 2026-12-22 Any MAPMA deploy that adds pages gets a Vercel usage check
Rule: after a deploy that multiplies pages or payload (sitemap, hubs, photo pages), read the Vercel usage page on day 1 and day 3, and keep a VERCEL_TOKEN in .secrets so the check runs from here.
Why: on 22 Dec the site went down with DEPLOYMENT_DISABLED (402) five days after the 5,586-page SEO build; nothing watched Vercel usage.

## 2026-12-22 Vercel free tier is not enough since the SEO build
Rule: the free Hobby team cannot carry mapma.org with 5,586 server-rendered pages; CPU use is checked on the Vercel usage page before any build that adds pages.
Why: Vercel paused the team on 21 Dec (Fluid Active CPU 129 % of 4 h), site offline until an upgrade or 20 Jan 2027.

## 2026-12-22 The photo database is the asset: read only during any hosting move
Rule: a hosting move never writes to Supabase or R2 (no migration, no DDL, no test insert). Before the move, every table goes to backups/<date>/ as JSON (photos with all metadata, profiles, comments, page_views, auth users). New API code writes the same columns as the old code.
Why: Badr, 22 Dec: "the database of photos with all metadata should be preserved, it is our real asset".

## 2026-12-22 MAPMA hosting: Cloudflare Pages static + Functions, no Vercel
Rule: mapma.org is served by Cloudflare Pages project mapma (static export plus Pages Functions for /api); deploy with scripts/cf/pages_direct_upload.py; Vercel is not used again.
Why: Vercel Hobby blocked the site on 21 Dec (fair use, fluid CPU) until 20 Jan; Badr refused Vercel Pro and asked for a free host that keeps SEO.

## 2026-12-23 Cloudflare Pages: how a deploy is made
Rule: bindings, vars and compatibility settings live in the Pages project settings (pages_direct_upload.py sets them before each deploy); the static build uses 2 workers; a full rebuild is one command, scripts/cf/rebuild_site.py; every deploy is followed by scripts/cf/check_api.py on www.mapma.org.
Why: on 23 Dec photo publishing failed because the R2 binding sent with the bundle was ignored, and a 23-worker build filled the laptop memory.

## 2026-12-23 New photos show without a rebuild
Rule: the static map page reads /api/photo-changes for photos added, edited or withdrawn since the build; hub pages, search-engine pages and the sitemap wait for the rebuild.
Why: a static page only knows the photos of its build day, and the pipeline adds photos every day.

## 2026-12-23 Never change a published script under the same name
Rule: a file under /_next/static keeps its name only if its content is unchanged. A changed script gets a new name.
Why: www.mapma.org caches these files for one year at the edge. The first two search fixes were published and visitors still got the old script.

## 2026-12-25 Art deco section: option 1 "La rue", top 10 iconic buildings
Rule: the section uses option 1 "La rue". Its first page shows the 10 most iconic art deco buildings of Casablanca, chosen by how many published guides and studies name them, never by which photos are easy to get. Photos come from the whole Adil Imad collection, MAPMA and free sources; comments are leads to test.
Why: Badr rejected the first 12 buildings as not the iconic ones (25 Dec).

## 2026-12-25 Art deco section: one page per building, enriched over time
Rule: the section lives at /art-deco. Each building has its own page, fed by content/art-deco/<slug>.json. When a new photo, drawing, advert, press article or study turns up, the file is completed and pushed; the page address never changes. The update steps are in content/art-deco/README.md.
Rule: every page shows what exists beyond photos: architect drawings, adverts, posters, press pages. "A regarder" shows thumbnails; one click opens the full picture. The introduction informs about the period and never describes the page itself.
Why: Badr approved the section on 25 Dec and asked for pages that grow as research goes on, with rich content.

## 2026-12-29 One public address, and fewer files per photo
Rule: pages on www.mapma.org answer 301 to the same page on mapma.org (functions/_middleware.js); files and /api answer on both hosts. Run scripts/cf/check_api.py on mapma.org. The static build drops the .txt router file of every photo page, and links to photo pages carry prefetch={false}.
Why: Google saw two copies of the site. The build of 29 Dec had 19,358 files out of the 20,000 the free Pages plan takes, about 100 photos from the point where every build stops.
