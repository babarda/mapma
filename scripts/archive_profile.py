"""Read-only profile of verified MAPMA photos (sources, regions, tag sizes).
Usage: py -3 scripts/archive_profile.py"""
import collections, json, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
env = dict(l.split("=", 1) for l in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines() if "=" in l)
u, k = env["NEXT_PUBLIC_SUPABASE_URL"].strip(), env["SUPABASE_SERVICE_ROLE_KEY"].strip()
rows, off = [], 0
while True:
    r = urllib.request.Request(u + "/rest/v1/photos?select=id,source,region,tags,year,city&status=eq.verified&order=id",
                               headers={"apikey": k, "Authorization": "Bearer " + k, "Range": f"{off}-{off+999}"})
    b = json.load(urllib.request.urlopen(r)); rows += b
    if len(b) < 1000: break
    off += 1000
C = collections.Counter
print("n", len(rows))
print("sources", C(x["source"] for x in rows).most_common(15))
print("regions", C(x["region"] for x in rows).most_common(8))
tc = C(t for x in rows for t in (x["tags"] or []))
print("tags>=8", sum(1 for v in tc.values() if v >= 8), "tags>=20", sum(1 for v in tc.values() if v >= 20))
print("noyear", sum(1 for x in rows if x["year"] is None))
