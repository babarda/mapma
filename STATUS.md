# STATUS - MAPMA

## NOW / NEXT (17 Dec 2026) SEO build passes locally, NOT deployed
- Done locally: photo pages /photo/<slug>, hubs (cities, decades, themes, topics, contributors), sitemap 5,586 URLs, robots with AI bots, llms.txt, home H1 + WebSite/Organization JSON-LD, pop-up pushes photo URL, map reads ?city ?tag ?theme ?from ?to ?q ?photo, timeline from 1830, translated chips and labels.
- Build fix: src\lib\supabase\server.ts getSupabasePublicReader (fetch revalidate 600, tag photos); admin photo PATCH/DELETE call revalidateTag.
- tsc and npm run build pass. Screenshots: review\seo_2026-12-16\after\. Home HTML 2.16 MB (405 KB gzip); map blank in the headless shot (check tiles).
- NEXT: check map renders, commit as Badr (no co-author), push main (Vercel deploy), verify live URLs, add DECISIONS entries (URL scheme, hub thresholds, city aliases).

## NOW / NEXT (16 Dec 2026, 14:45) SEO, GEO and UX audit done
- Audit: review\seo_2026-12-16\SEO_GEO_UX_AUDIT_2026-12-16.md. 521 sessions since 6 Sep, 62 % from ChatGPT, 96 % land on the home, sitemap has 4 URLs, no photo URLs.
- Bug fixed locally, NOT deployed: src\lib\db.ts read only 1,000 of 1,658 verified photos (Supabase max-rows). Paged read now. Type check not run (node_modules missing).
- NEXT: npm install + build, push the db.ts fix, then build /photo/[id]-[slug] pages + full sitemap with hreflang (audit step 2), then city pages starting with Casablanca.

## NOW / NEXT (09 Dec 2026, 19:25) PHOTOS: Adil Imad, lot 1 online, whole run waiting on one word from Badr
- ONLINE: lot 1, 10 photos, all verified, placement check 10 OK. Lot 2 (10 photos, mark erased in place, frame kept) ready and offline: `review\imad1_review10b_2026-12-09.html`.
- RULES locked 09 Dec (photo_pipeline\mapma_batch\DECISIONS.md): the mark is erased in place, the photo is never cut; the whole Imad run goes on one approval ("GO ALL"), a photo goes online only with photo, description and exact location checked.
- NEXT on "GO ALL": find and erase the mark on all 206 placed photos with an eye check, run the three checks (qc_imad.py), upload passing lots (upload_b64.py), verify pins, list the photos kept offline. Details and blockers: photo_pipeline\mapma_batch\STATUS.md.

## NOW / NEXT (09 Dec 2026, 16:40) PHOTOS: Adil Imad, 10 photos waiting for Badr's check
- WORK FOLDER moved out of the throwaway scratch session into `photo_pipeline\mapma_batch` (scripts, agents, registers, inputs 2026-12-05 with the 402 Imad photos, upload\imad1). Full backup of the old working copy, Pascal sets included: `D:\15_LAPTOP_OVERFLOW\mapma_batch_2026-12-09` (13,804 files, 3.78 GB). Never committed to GitHub (.gitignore).
- SCRAPED SO FAR: Adil Imad (group 140144899520054, user 1427869482): feed positions 1 to 331 (May to Nov 2026), 297 posts, 402 photos; 14 duplicates of Pascal removed, 388 kept. Placed on 5 Dec: 206 placed (43 building pins, 163 area pins), 91 held (no sourced spot), 6 out of scope, 85 skipped. Cleaned (contributor mark cut, verdict CLEAN): 125 in sets c, d, e, f; sets a and b have PNGs but no visual check file. Pascal Plaza before him: 1,348 photos live, all verified.
- STOPPED on 5 Dec (tokens): cleaner for sets a and b interrupted, build_upload31.py written but never run, nothing of Adil Imad is online.
- REVIEW BATCH 09 Dec: `review\imad1_review10_2026-12-09.html`, 10 photos (build_review10.py), manifest `photo_pipeline\mapma_batch\upload\imad1_review10\manifest.json`. All 10 pins read back from OpenStreetMap: nearest named element is the subject (2 to 20 m).
- NEXT: on Badr's OK of the 10, upload them (serve_upload.py 8894 on the laptop IP, up_v2.js in a www.mapma.org/robots.txt tab, then py -3 ..\mapma_place_check.py verify upload\imad1_review10_submitted.json). Then finish sets a and b (rerun agents/cleaner_brief_imad1.txt with SETS=ab), run build_upload31.py, upload the other 115 cleaned photos, then the 81 placed but not cleaned (a and b). 91 held stay off the map until a source places them. Harvest of the Imad feed beyond position 331 still to do.

Updated 2026-09-06.

## Where we are
- MAPMA, Morocco photographic memory. Next.js 14 + Supabase + R2 + Gemini,
  live at https://mapma.org on Vercel (auto-deploy from GitHub main,
  repo babarda/mapma). DNS on Cloudflare (DNS only, not proxied).
- Visitor analytics: LIVE and verified 2026-09-06 (commit e3d37b6).
  - Migration 0006 applied to Supabase (project rzcmpdfllzvcmrtdvltu) via the
    SQL editor. Table public.page_views exists, RLS on.
  - Tracker `src/components/analytics/Tracker.tsx` posts one view per route
    change to `POST /api/track`. Verified end to end: real visits land, a
    Google referrer is classified as "search", session entry detected, device
    and country filled. Two test rows were deleted after verification.
  - Dashboard: https://mapma.org/admin/analytics (admin role only, linked as
    "Visitors" from /admin). Visitors, sessions, page views, daily chart,
    channels, referrers, UTM campaigns, pages, countries, devices, languages,
    over 7 / 30 / 90 days.
  - Local preview: Documents\.claude\launch.json entry "mapma", port 3010.

## Next action
- Nothing pending. Feature is done. Optional follow-ups, only if he asks:
  1. Exclude his own admin browsing from counts (today the tracker skips
     /admin/* but still counts his visits to / and /profile).
  2. Save a Supabase personal access token in Projects\MAPMA\.secrets so
     future migrations run without his browser sign-in (Management API
     POST /v1/projects/{ref}/database/query). No token or DB password is on
     disk today, which is why 0006 needed the SQL editor.

## Do not break
- node_modules and tsconfig.tsbuildinfo are stale build artefacts, not sources.
- `.env.local` holds the live keys; never print them.
