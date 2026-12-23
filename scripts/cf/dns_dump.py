"""Dump every DNS record of zone mapma.org to review/cf_move_2026-12-22/dns_before.json."""
import json, sys
from cf_common import *

recs = list_dns()
OUT.mkdir(parents=True, exist_ok=True)
name = sys.argv[1] if len(sys.argv) > 1 else "dns_before.json"
(OUT / name).write_text(json.dumps(recs, indent=2), encoding="utf-8")
print(f"{len(recs)} records -> {OUT / name}")
for r in recs:
    print(f"{r['type']:6} {r['name']:32} {str(r['content'])[:60]:60} proxied={r.get('proxied')}")
