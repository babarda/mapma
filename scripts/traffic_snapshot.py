"""Read-only snapshot of MAPMA page_views (Supabase REST, service role from .env.local).
Prints aggregates only, never keys. Usage: py -3 scripts/traffic_snapshot.py [days]"""
import json, sys, urllib.request, collections, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
env = {}
for line in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines():
    if "=" in line and not line.strip().startswith("#"):
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"')
url, key = env["NEXT_PUBLIC_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"]
days = int(sys.argv[1]) if len(sys.argv) > 1 else 90
since = (dt.datetime.utcnow() - dt.timedelta(days=days)).isoformat()

rows, off = [], 0
while True:
    q = f"{url}/rest/v1/page_views?select=ts,path,locale,referrer_host,channel,country,device,visitor_hash,is_entry&ts=gte.{since}&order=ts.asc"
    req = urllib.request.Request(q, headers={"apikey": key, "Authorization": f"Bearer {key}", "Range": f"{off}-{off+999}"})
    batch = json.load(urllib.request.urlopen(req, timeout=60))
    rows += batch
    if len(batch) < 1000:
        break
    off += 1000

print(f"views={len(rows)} days={days} first={rows[0]['ts'][:10] if rows else '-'} last={rows[-1]['ts'][:10] if rows else '-'}")
vis = {(r["ts"][:10], r["visitor_hash"]) for r in rows}
print("visitor-days", len(vis))
# sessions: split by is_entry per visitor
sess = collections.defaultdict(list)
cur = {}
for r in rows:
    h = r["visitor_hash"]
    if r["is_entry"] or h not in cur:
        cur[h] = (h, r["ts"])
    sess[cur[h]].append(r)
n = len(sess)
single = sum(1 for s in sess.values() if len(s) == 1)
print(f"sessions={n} single_page={single} ({single*100//max(n,1)}%) avg_views={len(rows)/max(n,1):.2f}")
C = collections.Counter
print("entry paths", C(s[0]["path"] for s in sess.values()).most_common(10))
print("all paths", C(r["path"] for r in rows).most_common(15))
print("channels", C(s[0]["channel"] for s in sess.values()).most_common())
print("referrers", C(s[0]["referrer_host"] for s in sess.values()).most_common(15))
print("countries", C(s[0]["country"] for s in sess.values()).most_common(10))
print("devices", C(s[0]["device"] for s in sess.values()).most_common())
print("locales", C(r["locale"] for r in rows).most_common())
wk = C()
for s in sess.values():
    d = dt.date.fromisoformat(s[0]["ts"][:10])
    wk[(d - dt.timedelta(days=d.weekday())).isoformat()] += 1
print("sessions per week", sorted(wk.items()))
