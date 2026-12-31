-- Author: Badr Abardazzou
-- Applied 2026-12-31 with Badr's OK.
-- Every write to photos goes through the server with the service role
-- (functions/_lib/db.ts, src/lib/db.ts, the photo pipeline). The browser
-- client only signs in. Without this, a signed-in user could PATCH their own
-- row through PostgREST (status, image_url, facet columns) and skip review,
-- because the policy "authors update own photos" has no column limit.
revoke insert, update, delete, truncate, trigger on table public.photos from anon, authenticated;
