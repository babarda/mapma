"""check_urls.py <base_url> [--sitemap-from URL] [--limit N]
Fetch sitemap.xml from base (or --sitemap-from, e.g. the old Vercel copy), rewrite every <loc> to base,
request all with concurrency 16, count by status, write non-200 to url_check_<host>.csv.
Also checks robots.txt, llms.txt and /googled01f0f89176ac393.html."""
import argparse, collections, csv, re, sys, urllib.parse, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from cf_common import OUT

UA = {"User-Agent": "mapma-url-check/1.0"}


def fetch(url, body=False):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, (r.read() if body else r.read(1)), r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, b"", url
    except Exception as e:
        return f"ERR {type(e).__name__}", b"", url


def locs(xml, seen):
    out = []
    for u in re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", xml):
        if u.endswith(".xml") and u not in seen:  # sitemap index
            seen.add(u)
            st, b, _ = fetch(u, True)
            if st == 200:
                out += locs(b.decode("utf-8", "replace"), seen)
        else:
            out.append(u)
    return out


ap = argparse.ArgumentParser()
ap.add_argument("base")
ap.add_argument("--sitemap-from")
ap.add_argument("--limit", type=int)
a = ap.parse_args()
base = a.base.rstrip("/")
host = urllib.parse.urlparse(base).netloc.replace(":", "_")
src = (a.sitemap_from or base).rstrip("/") + "/sitemap.xml"
st, b, _ = fetch(src, True)
if st != 200:
    sys.exit(f"sitemap {src} -> {st}. Retry with --sitemap-from <host that serves it>")
urls = []
for u in locs(b.decode("utf-8", "replace"), {src}):
    p = urllib.parse.urlparse(u)
    urls.append(base + p.path + (("?" + p.query) if p.query else ""))
urls = list(dict.fromkeys(urls))
if a.limit:
    urls = urls[: a.limit]
print(f"sitemap {src}: {len(urls)} unique URLs, checking on {base}")

def one(u):
    s, _, final = fetch(u)
    return u, s, final

with ThreadPoolExecutor(16) as ex:
    res = list(ex.map(one, urls))
cnt = collections.Counter(str(s) for _, s, _ in res)
print("status counts:", dict(cnt))
bad = [r for r in res if r[1] != 200]
OUT.mkdir(parents=True, exist_ok=True)
path = OUT / f"url_check_{host}.csv"
with open(path, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["url", "status", "final_url"]); w.writerows(bad)
print(f"non-200: {len(bad)} -> {path}")
for u, s, fu in bad[:20]:
    print("  ", s, u)
print("extras:")
for p in ["/robots.txt", "/llms.txt", "/googled01f0f89176ac393.html"]:
    s, _, _ = fetch(base + p)
    print(f"  {p} -> {s}")
sys.exit(1 if bad else 0)
