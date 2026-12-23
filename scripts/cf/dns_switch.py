"""Move mapma.org from Vercel to Cloudflare Pages project 'mapma'.
Dry-run by default (prints the plan). --apply performs it.
Plan: attach custom domains mapma.org and www.mapma.org to the Pages project; replace apex A/AAAA records
pointing at Vercel and any www CNAME/A to Vercel with proxied CNAME -> mapma.pages.dev (apex flattening).
Every other record (MX, TXT, R2 img.mapma.org, Google verification, ...) is left untouched.
Needs a token with Zone > DNS > Edit and Pages edit. Reads CF_API_TOKEN from .secrets first, then wrangler."""
import argparse, json, sys
from cf_common import *

TARGET = "mapma.pages.dev"
VERCEL_IPS = {"216.198.79.1", "64.29.17.1", "76.76.21.21"}
DOMAINS = ["mapma.org", "www.mapma.org"]


def is_vercel(r):
    c = str(r["content"]).lower()
    return r["type"] in ("A", "AAAA") and c in VERCEL_IPS or "vercel" in c


ap = argparse.ArgumentParser()
ap.add_argument("--apply", action="store_true")
a = ap.parse_args()

recs = list_dns()
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "dns_before_switch.json").write_text(json.dumps(recs, indent=2), encoding="utf-8")

plan_del, plan_add, keep = [], [], []
for r in recs:
    if r["name"] in DOMAINS and (is_vercel(r) or (r["type"] in ("A", "AAAA", "CNAME") and r["content"] != TARGET)):
        plan_del.append(r)
    else:
        keep.append(r)
for d in DOMAINS:
    if not any(r["name"] == d and r["type"] == "CNAME" and r["content"] == TARGET for r in recs):
        plan_add.append({"type": "CNAME", "name": d, "content": TARGET, "proxied": True, "ttl": 1,
                         "comment": "MAPMA move to Cloudflare Pages 2026-12-22"})

print("PLAN" + ("" if a.apply else " (dry run, nothing changed)"))
print(f"0. attach Pages custom domains {DOMAINS} to project {PROJECT}")
for r in plan_del:
    print(f"DELETE {r['type']:6} {r['name']:20} {r['content']}  (id {r['id']})")
for r in plan_add:
    print(f"ADD    {r['type']:6} {r['name']:20} {r['content']} proxied")
print(f"KEEP   {len(keep)} other records untouched:")
for r in keep:
    print(f"       {r['type']:6} {r['name']:32} {str(r['content'])[:50]}")
if not a.apply:
    sys.exit(0)

for d in DOMAINS:
    st, j = call("POST", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/domains", {"name": d})
    print("attach", d, st, "ok" if j.get("success") else j.get("errors"))
    if not j.get("success") and not any("already" in str(e).lower() for e in j.get("errors", [])):
        sys.exit("stop: domain attach failed, DNS untouched")
# Delete first, then add (a name cannot hold a CNAME beside A). Brief gap is seconds; Vercel is already blocked.
for r in plan_del:
    st, j = call("DELETE", f"/zones/{ZONE}/dns_records/{r['id']}")
    print("delete", r["type"], r["name"], r["content"], "ok" if j.get("success") else j.get("errors"))
for r in plan_add:
    st, j = call("POST", f"/zones/{ZONE}/dns_records", r)
    print("add", r["name"], "ok" if j.get("success") else j.get("errors"))
call_after = list_dns()
(OUT / "dns_after.json").write_text(json.dumps(call_after, indent=2), encoding="utf-8")
print("after:", len(call_after), "records -> dns_after.json")
st, j = call("GET", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/domains")
for d in j.get("result") or []:
    print("domain", d.get("name"), d.get("status"))
