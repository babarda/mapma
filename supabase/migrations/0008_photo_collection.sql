-- Collection or series printed on a card ("Le Maroc Illustré", "Villes du Maroc").
-- Author: Badr Abardazzou, 2026-12-31. Filled by scripts/facets/fill.mjs, like 0007.
alter table public.photos add column if not exists collection text;
create index if not exists photos_collection_idx on public.photos (collection);
