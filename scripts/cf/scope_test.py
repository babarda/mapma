"""Create then delete a TXT record to prove DNS write scope. Changes nothing lasting."""
from cf_common import *
st, j = call("POST", f"/zones/{ZONE}/dns_records",
             {"type": "TXT", "name": "_cf-scope-test.mapma.org", "content": "scope-test", "ttl": 60})
if not j.get("success"):
    print("DNS WRITE: NO", st, j.get("errors")); raise SystemExit(1)
rid = j["result"]["id"]
st2, j2 = call("DELETE", f"/zones/{ZONE}/dns_records/{rid}")
print("DNS WRITE: YES, create ok, delete", "ok" if j2.get("success") else f"FAILED {j2.get('errors')} (remove record {rid} by hand)")
