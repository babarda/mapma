# Art deco section: how to update a building page

Each building has one file here (`rialto.json`, `vox.json`, ...). The page is built from that file.

## Add a fact, a photo or a document

1. Put the picture in `public/images/art-deco/` (`<building>_<subject>.jpg`, 1600 px wide at most, no third-party mark).
2. Edit `<building>.json`:
   - `lead`: the opening photo and text.
   - `rows`: rows of photos and texts. Each new subject gets its own row.
   - `look`: the "À regarder" details. `box` is the part of the photo to show, in % (left, top, right, bottom).
   - `documents`: drawings, adverts, press articles.
   - `sources`: one line per source used.
   - `updated`: today's date, shown on the page.
3. Run `py -3 scripts/art_deco_images.py`. It cuts the thumbnails and stops if a picture is missing.
4. Run `npm run typecheck`, look at the page, commit and push to `main`.

## Add a building

Create its file, then add its name to `buildings` in `index.json`. The street, the list, the sitemap and `llms.txt` follow.

## What updates by itself

The block "Dans les archives de MAPMA" reads the photo archive by tag (`tags` in the building file). A new photo tagged with the building appears at the next rebuild, every 3 hours.

## Rules

- Articles are in French. Only facts found in a document are published; a claim from a single comment is not.
- `*title*` puts a film or book title in italics.
- Colourised photos are shown in black and white. Free-licence photos carry their author and licence (`credit`).
- No name of a newspaper, book, website or researcher in the visible text. Sources and photo credits (`sources`, `bibliography`, `photo_credits`) appear only in the small grey block at the bottom of the page.
- No open question on a page: what is not known is left out.
