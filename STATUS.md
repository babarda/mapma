## NOW / NEXT (2026-12-25 01:00) MIGRATION REPAIR COMPLETE, NOTHING RUNNING
- Live: commit 5344a19, GitHub run 51672546688 succeeded (25 Dec 00:55). check_api.py 51 of 51 after it.
- Rebuild schedule: every 3 h at minute 17 (was every 6 h on the full hour; GitHub ran only 2 of the 4 daily slots on 24 Dec). First scheduled run at the new time not seen yet.
- Photos: 1,811 public, 1,808 with their own page. The 3 newest show on the map at once and get their page at the next rebuild.
- Checked 25 Dec: Arabic map loading text is in the live page; Arabic error screen seen live and "try again" recovers the map.
- Checked on the real server code with stand-ins for login, database and storage, not by a live request: SVG upload refused (400, nothing written), also when labelled JPEG; PATCH on an unknown id answers 404.
- Keys: Badr decided on 25 Dec that they stay as they are. Do not ask again. GITHUB_TOKEN expires 22 Jan 2027; it is only needed to change GitHub secrets or read runs, the rebuild does not use it.
- Exact next action: none for the migration. If new photos lack a page for more than a day, look at the Actions page of babarda/mapma, then push any commit to main to start a rebuild.

## (earlier, 2026-12-24 02:00) MIGRATION REPAIR FINISHED, GITHUB REBUILDS THE SITE
- Live: commit 9896e72, published by GitHub Actions run 51454298763 (24 Dec 01:39). Build plus publish takes about 7 min. Runs on every push to main and every 6 h.
- Checked live: check_api.py 51 of 51; 1,737 photo pages; 108 sampled pages 200 (run before the last pop-up change); French map loading text and full pop-up seen at 1280 x 600.
- Not seen on screen: Arabic loading text, translated error page. Not replayed live: SVG upload refusal, PATCH on an unknown photo id while signed in.
- Laptop rebuild (rebuild_site.py, rebuild_when_plugged.py) is only a fallback now.
- Exact next action: both keys were pasted in a chat, so Badr rolls CF_PAGES_TOKEN and regenerates GITHUB_TOKEN into .secrets; then update the GitHub secret CLOUDFLARE_API_TOKEN from .secrets and push to prove a run. GITHUB_TOKEN expires 22 Jan 2027 (only needed to change secrets).

## (earlier, 2026-12-24 01:00) ALL FUNCTIONS TESTED LIVE, ONE FULL REBUILD LEFT
- Live: pages of e7a3f30c, functions of d400f5f1 (23 Dec 21:17). Rollback: d00a0800, e7a3f30c, c06bacf6. check_api.py 51 of 51 on 24 Dec.
- Tested live, signed in, on one test photo now deleted: display name, upload, edit and save, comment, delete. After the delete: photo page 404, both images 404, comments empty, out of /api/photos, listed in /api/photo-changes removed. Site back to 1,736 public photos.
- Fixed live: unknown photo id answers 404 (signed-in case not replayed), deleted photo leaves the map, uploads accept JPEG, PNG and WebP only (filter tested on real first bytes, not by a live SVG upload).
- Committed, NOT live until a full rebuild: "Loading map" and error page in French and Arabic; map pop-up cut at the bottom on short screens (MoroccoMap popupDrop, anchor bottom, type check only, not seen on screen yet).
- Rebuild: starts by itself when the charger is in (log AppData/Local/mapma-build/rebuild_1224.log), build only. Then look at /fr?photo=<id> on a short window, then publish with pages_direct_upload.py --branch main --dir out --functions-dir functions.
- Automatic rebuild on GitHub: all 11 secrets set on 24 Dec 01:20 (names in deploy.yml). It runs on every push to main and every 6 h. Keys in .secrets: CF_PAGES_TOKEN, GITHUB_TOKEN (Secrets write and Actions read, expires 22 Jan 2027, cannot start a run: push instead).
- Push from here: git push https://babarda@github.com/babarda/mapma.git (plain push opens a sign-in window).

## (earlier, 2026-12-23 20:30) REPAIR AND FULL REBUILD LIVE, NOTHING RUNNING
- Live: deployment e7a3f30c (23 Dec 18:50), 1,714 photo pages. check_api.py 51 of 51, page sample 116 of 116. Rollback: c06bacf6, eb33c21c, fd338df5.
- The temporary 12:12 hotfix is gone, the source fix is live. New photos show on the map without a rebuild (1,734 on 23 Dec evening); their own pages need one.
- Seen on screen: map, search, gallery, photo window in French, phone width 375 px, visitors page, admin photo list.
- Not tested because it writes to the database: upload, comment, display name, saving a photo edit.
- Known, minor: editing an unknown photo id answers 500 instead of 404; a hard-deleted photo stays on the map until a rebuild; "Loading map" and the error page are English only.
- Exact next action: on Badr's OK, commit as Badr, push fix/cloudflare-api and set the GitHub repo secrets, so deploy.yml rebuilds by itself. Until then: scripts/cf/rebuild_site.py by hand, one run at a time. Cut upload: run pages_direct_upload.py again without --resume-log.

## (earlier, 2026-12-23 12:40) CLOUDFLARE REPAIR LIVE, FULL REBUILD RUNNING
- Live: deployment c06bacf6 (23 Dec 12:12). check_api.py 51 of 51 at 12:38. Rollback: eb33c21c, fd338df5.
- Fixed live 12:12: typing one letter in search, or any filter, crashed the map page ("No cluster with the specified id."). Cause: MoroccoMap asked a new Supercluster index for ids of the old one. Live fix is a renamed script plus an HTML rewrite in fn_build_hot, TEMPORARY: the rebuild replaces both with the source fix.
- Lesson: /_next/static is cached one year at the edge on www. A changed file needs a NEW name, republishing the same name changes nothing.
- Rebuild started 12:33: log AppData/Local/mapma-build/rebuild_1223.log (build about 3 h, then upload). It publishes by itself.
- Ships with the rebuild: map crash source fix, photos on the map before tiles finish, /?photo= opens in place with the full pop-up, live merge of new photos, timeline follows new photos, French and Arabic labels in the pop-up and photo window, zoom buttons no longer over the gallery, phone header, page titles, upload text for guests.
- Exact next action: when the log says published, run scripts/cf/check_api.py https://www.mapma.org, type in the search box on /fr, look at /fr on phone width.
- Files in play: src/components/map/MoroccoMap.tsx, src/components/explore/ExploreClient.tsx, src/components/photo/PhotoDetail.tsx, functions/**, scripts/cf/*. Branch fix/cloudflare-api, nothing committed or pushed.
- Open: daily rebuild. The GitHub workflow (deploy.yml, every 6 h) needs Badr's OK to push and the repo secrets; until then rebuild_site.py runs by hand.

## NOW / NEXT (2026-12-22 19:45) LIVE ON CLOUDFLARE PAGES
- mapma.org LIVE since 19:42 on Cloudflare Pages (deployment 06e94d11, static, 13,491 files). DNS: apex + www CNAME mapma.pages.dev proxied; img.mapma.org unchanged; Vercel records deleted (backup review/cf_move_2026-12-22/dns_before.json).
- Deploy tool: scripts/cf/pages_direct_upload.py (wrangler stalls on this upload). Hash cache in AppData/Local/mapma-build/hash_cache.json, OAuth auto refresh.
- NEXT: functions bundle (API: map-style, photos upload, comments, admin) gives 401 on deployment POST; base map tiles empty until /api/map-style is served. Then commit + push as Badr, GitHub secrets for the deploy workflow.
- Exact next action: fix the functions 401. pages_direct_upload.py without --no-functions builds the bundle (wrangler pages functions build) and POSTs _worker.bundle with bindings from wrangler.toml (R2 IMAGES, vars); Cloudflare answers 401 code 10000. First test on branch s5test with a bundle WITHOUT the r2 binding to see if the R2 binding causes it; if the OAuth token lacks the scope, create a Pages Edit API token in Claude Edge (dash.cloudflare.com/profile/api-tokens) and save it to .secrets as CF_PAGES_TOKEN.
- Files in play: scripts/cf/pages_direct_upload.py, wrangler.toml, functions/** (repo) and AppData/Local/mapma-build (out/, functions/, hash_cache.json). The office network resets *.pages.dev: test through mapma.org or a preview alias with a custom domain.
- Uncommitted: all MAPMA changes of 22 Dec (static export, functions, workflows, revalidate 86400, parked OG images, cf scripts). Commit as Badr only, after the API part works; pushing triggers .github/workflows/deploy.yml, which needs GitHub secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
- DECISIONS.md entry to append: 2026-12-22 MAPMA hosting = Cloudflare Pages static + Functions, no Vercel.
- Database and R2: untouched, read only. Backup backups/2026-12-22/.

# STATUS - MAPMA

## NOW / NEXT (22 Dec 2026, 12:10) MOVE OFF VERCEL TO CLOUDFLARE PAGES, IN PROGRESS
- Cause: Vercel Hobby softBlock FAIR_USE_LIMITS_EXCEEDED (fluidCpuDuration), 21 Dec, unpause 20 Jan 2027. Badr chose option 1: Cloudflare Pages static + Functions, live TODAY.
- Agents: S1 static export (`npm run build:static` -> out/), Pages project "mapma", deploy, then DNS switch; S2 functions/api/** Pages Functions (R2 bucket mapma-images); S3 DONE (src/lib/resize.ts, upload/page.tsx, .github/workflows/deploy.yml + keepalive.yml, vercel.json crons removed); S4 DONE (scripts/cf: dns_dump, dns_switch, check_urls, head_diff).
- Secrets in .secrets: VERCEL_TOKEN (team), CF_API_TOKEN (DNS Edit, zone mapma.org only, created 22 Dec). Wrangler OAuth does Pages.
- DNS before (dns_dump): apex + www CNAME a32a08063f051b1a.vercel-dns-017.com; img.mapma.org CNAME public.r2.dev proxied (keep); 2 TXT _vercel.
- Data rule: Supabase + R2 read only during the move. Backup of every table: backups/2026-12-22 + D:/15_LAPTOP_OVERFLOW/MAPMA_db_backup_2026-12-22.
- Missing for auto rebuild: GitHub repo secrets (PAT lacks Secrets permission) and a CLOUDFLARE_API_TOKEN with Pages Edit for Actions. Until then deploy from the laptop.
- NEXT: S1 deploys to mapma.pages.dev, check_urls.py all 200 + head_diff, dns_switch.py --apply, verify live mapma.org; commit as Badr, push main.

## NOW / NEXT (22 Dec 2026) SITE OFFLINE: Vercel paused the account
- Since 21 Dec 12:59 UTC every mapma.org URL answers HTTP 402 DEPLOYMENT_DISABLED. Vercel mail 21 Dec: free team babardas-projects used 129 % of Fluid Active CPU (4 h); warnings 18 Dec (75 %), 19 Dec (90 %), 20 Dec (108 %, ISR writes 75 %). Unpause by itself on 20 Jan 2027.
- Fix waits on Badr: Upgrade to Pro on vercel.com/babardas-projects (payment). Access register row 100.
- Photo pipeline keeps reading and preparing lots offline; nothing can go online while the site is down.
- NEXT after unpause: cut server CPU (5,586 server-rendered pages since the 17 Dec SEO build, bots in robots.txt), check usage page daily.

## NOW / NEXT (22 Dec 2026) SITE DOWN: Vercel disabled the deployment
- Fact: every URL (mapma.org, www, /cities, /api) answers 402 with header X-Vercel-Error: DEPLOYMENT_DISABLED (probe 22 Dec 08:02 UTC). Code and Supabase not involved.
- Vercel API (team token, 22 Dec): softBlock reason FAIR_USE_LIMITS_EXCEEDED, overage type fluidCpuDuration, blocked 21 Dec 2026 ~13:00 UTC, unpauseAt 20 Jan 2027 ~13:00 UTC. Plan hobby.
- Local fix, not pushed (push needs Badr's OK): revalidate 600 -> 86400 on 12 page types; per-photo OG/twitter ImageResponse routes parked in review\parked_2026-12-22 (photo page metadata already points share cards to the photo itself). tsc OK.
- No Vercel token on the laptop, so the usage page and the fix wait on Badr. NEXT: read usage, then cut the overrun (static pages, lighter home) or move to Pro.

## NOW / NEXT (21 Dec 2026) Supabase egress fix live, commit 31f81cd
- Cause: archive read 2.2 MB > 2 MB Next.js cache limit, so every render hit Supabase (23,524 REST calls on 20 Dec). Supabase warns of restrictions from 20 Jan 2027 above 5.5 GB egress.
- Fix: archive served from R2 snapshot archive/verified-photos.json (6 h max age, dropped on publish/edit/delete). Live check: snapshot 1,708 photos.
- Security: revoked anon/authenticated on st_estimatedextent, search_path set on photos_in_bbox, spatial_ref_sys grants revoked (RLS on it needs owner, left as is).
- NEXT: check REST count on 22-23 Dec via Management API (token in .secrets); turn on leaked password protection in Auth settings.

## NOW / NEXT (17 Dec 2026, live) SEO build deployed, commit 9e42255
- Live check: /, /cities, /city/casablanca, /decade/1950s, a photo page, /fr/cities, sitemap (5,586 URLs), robots all 200.
- 17 Dec: Search Console verified (URL prefix https://mapma.org/, file public/googled01f0f89176ac393.html, keep it), sitemap submitted.
- NEXT: Bing import from GSC (Badr), check GSC indexing in a week, lighten home payload, story pages from sourced text.

## (earlier 17 Dec) SEO build passes locally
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
