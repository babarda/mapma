-- 0007 Shared facets on every photo (rule 31 Dec 2026, "everything interlinked").
-- City, decade, theme (categories), source and place already exist (place = content/places.json,
-- filed at build time). This adds the facets that had no field: kind, orientation, photographer,
-- publisher, people, trades. scripts/facets/fill.mjs fills them before every static build from the
-- row's own title, tags, source and facet_hints; a field listed in facet_basis.manual is never
-- overwritten. Additive only: no existing column changes, inserts that omit these columns still work.
-- Author: Badr Abardazzou, 2026-12-31.

alter table public.photos
  add column if not exists kind         text,
  add column if not exists orientation  text,
  add column if not exists photographer text,
  add column if not exists publisher    text,
  add column if not exists people       text[] not null default '{}',
  add column if not exists trades       text[] not null default '{}',
  -- Where each value comes from (title, printed caption, source line, measured thumbnail...).
  add column if not exists facet_basis  jsonb not null default '{}'::jsonb,
  -- Raw readings from an upload pipeline (printed caption, publisher line, people named), normalised by fill.mjs.
  add column if not exists facet_hints  jsonb,
  add column if not exists facets_at    timestamptz;

do $$ begin
  alter table public.photos add constraint photos_kind_chk
    check (kind is null or kind in ('photographie', 'carte-postale', 'plan', 'portrait'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.photos add constraint photos_orientation_chk
    check (orientation is null or orientation in ('portrait', 'paysage', 'carre'));
exception when duplicate_object then null; end $$;

create index if not exists photos_people_idx       on public.photos using gin (people);
create index if not exists photos_trades_idx       on public.photos using gin (trades);
create index if not exists photos_photographer_idx on public.photos (photographer);
create index if not exists photos_publisher_idx    on public.photos (publisher);
