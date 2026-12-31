-- Author: Badr Abardazzou, 2026-12-31.
-- Street facet. street = today's OpenStreetMap name of the street or square
-- the photo shows; street_old = the name as printed on the period source.
-- Filled only by scripts/facets/fill.mjs from content/facets/streets.json,
-- an export of the checked entries of the street-name dictionary.
alter table public.photos add column if not exists street text;
alter table public.photos add column if not exists street_old text;
create index if not exists photos_street_idx on public.photos (street);
