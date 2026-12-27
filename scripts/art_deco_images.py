"""Prepare the pictures of the Art deco pages.

Reads content/art-deco/<slug>.json, checks that every picture exists in
public/images/art-deco/ (including the inventory pictures marked public), cuts the "look" thumbnails and writes the size of
each picture to content/art-deco/images.json.

Run after any change of text or picture:  py -3 scripts/art_deco_images.py
Author: Badr Abardazzou
"""
import glob
import json
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CONTENT = os.path.join(ROOT, "content", "art-deco")
IMAGES = os.path.join(ROOT, "public", "images", "art-deco")


def names(node):
    if isinstance(node, dict):
        if isinstance(node.get("img"), str):
            yield node["img"]
        for value in node.values():
            yield from names(value)
    elif isinstance(node, list):
        for value in node:
            yield from names(value)


def main():
    used, missing, thumbs = set(), set(), set()
    for path in sorted(glob.glob(os.path.join(CONTENT, "*.json"))):
        if path.endswith("images.json"):
            continue
        with open(path, encoding="utf-8") as f:
            b = json.load(f)
        if "look" not in b:  # index.json
            continue
        # Inventory pictures with a free licence are shown on the page (saved as <stem>.jpg).
        public = [os.path.splitext(m["file"])[0] for m in b.get("images", []) if m.get("public")]
        for n in list(names(b)) + public:
            used.add(n)
            if not os.path.exists(os.path.join(IMAGES, n + ".jpg")):
                missing.add(f"{b['slug']}: {n}.jpg")
        for i, look in enumerate(b["look"], 1):
            src = os.path.join(IMAGES, look["img"] + ".jpg")
            if not os.path.exists(src):
                continue
            im = Image.open(src).convert("RGB")
            x0, y0, x1, y1 = look["box"]
            im = im.crop((round(im.width * x0 / 100), round(im.height * y0 / 100),
                          round(im.width * x1 / 100), round(im.height * y1 / 100)))
            im.thumbnail((640, 640), Image.LANCZOS)
            exif = Image.Exif()
            exif[315] = "Badr Abardazzou"
            name = f"d_{b['slug']}_{i}"
            im.save(os.path.join(IMAGES, name + ".jpg"), quality=84, exif=exif, optimize=True)
            thumbs.add(name)
    if missing:
        sys.exit("missing pictures:\n" + "\n".join(sorted(missing)))
    sizes = {}
    for n in sorted(used | thumbs):
        with Image.open(os.path.join(IMAGES, n + ".jpg")) as im:
            sizes[n] = list(im.size)
    with open(os.path.join(CONTENT, "images.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(sizes, f, indent=0)
        f.write("\n")
    extra = {os.path.splitext(x)[0] for x in os.listdir(IMAGES)} - set(sizes)
    print(f"{len(used)} pictures, {len(thumbs)} thumbnails, unused: {sorted(extra)}")


if __name__ == "__main__":
    main()
