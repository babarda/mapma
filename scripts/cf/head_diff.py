"""head_diff.py <base_a> <base_b> <paths...>
Compare title, meta description, canonical, hreflang, og/twitter tags and JSON-LD of each path on two hosts.
Canonical/hreflang/og:url values that start with a host are compared as printed (no rewriting)."""
import json, re, sys, urllib.request, urllib.error
from html.parser import HTMLParser


class P(HTMLParser):
    def __init__(s):
        super().__init__(); s.d = {}; s.t = False; s.j = False; s.buf = ""
    def add(s, k, v):
        s.d.setdefault(k, []).append(v)
    def handle_starttag(s, tag, at):
        a = dict(at)
        if tag == "title": s.t = True; s.buf = ""
        elif tag == "meta":
            k = a.get("name") or a.get("property")
            if k and (k == "description" or k.startswith(("og:", "twitter:")) or k == "robots"):
                s.add("meta " + k, a.get("content", ""))
        elif tag == "link":
            rel = a.get("rel", "")
            if rel == "canonical": s.add("canonical", a.get("href", ""))
            elif rel == "alternate" and a.get("hreflang"): s.add("hreflang " + a["hreflang"], a.get("href", ""))
        elif tag == "script" and a.get("type") == "application/ld+json":
            s.j = True; s.buf = ""
    def handle_data(s, x):
        if s.t or s.j: s.buf += x
    def handle_endtag(s, tag):
        if tag == "title" and s.t: s.t = False; s.add("title", s.buf.strip())
        elif tag == "script" and s.j:
            s.j = False
            try: s.add("jsonld", json.dumps(json.loads(s.buf), sort_keys=True))
            except Exception: s.add("jsonld", "INVALID " + s.buf[:80])


def head(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "mapma-head-diff/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            html = r.read().decode("utf-8", "replace"); st = r.status
    except urllib.error.HTTPError as e:
        return e.code, {}
    except Exception as e:
        return f"ERR {e}", {}
    p = P(); p.feed(html)
    return st, p.d


if len(sys.argv) < 4:
    sys.exit(__doc__)
A, B = sys.argv[1].rstrip("/"), sys.argv[2].rstrip("/")
diffs = 0
for path in sys.argv[3:]:
    sa, da = head(A + path); sb, db = head(B + path)
    print(f"== {path}  A={sa} B={sb}")
    for k in sorted(set(da) | set(db)):
        if sorted(da.get(k, [])) != sorted(db.get(k, [])):
            diffs += 1
            print(f"  DIFF {k}\n    A: {da.get(k)}\n    B: {db.get(k)}")
print(f"total differing fields: {diffs}")
sys.exit(1 if diffs else 0)
