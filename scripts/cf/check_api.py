"""Check every MAPMA API route and key page of a deployment. Read only: no write reaches the database.

Author: Badr Abardazzou, 2026-12-22.
Usage: py -3 scripts/cf/check_api.py [https://www.mapma.org]      exit 1 when a check fails
"""
import time
import concurrent.futures as cf
import sys

import requests

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://www.mapma.org").rstrip("/")
ZERO = "00000000-0000-0000-0000-000000000000"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) mapma-check", "Accept-Language": "en"}
J = "json"
H = "html"
# method, path, expected status, kind, request options, extra test on the answer
CHECKS = [
    ("GET", "/api/keepalive", 200, J, {}, lambda r: r.json().get("db") is True),
    ("GET", "/api/map-style", 200, J, {}, lambda r: len(r.json()["layers"]) > 10),
    ("GET", "/api/geocode?q=Casablanca", 200, J, {}, lambda r: len(r.json()["results"]) > 0),
    ("GET", "/api/photos", 200, J, {}, lambda r: len(r.json()["photos"]) > 1000),
    ("GET", "/api/comments", 400, J, {}, None),
    ("GET", f"/api/comments?photoId={ZERO}", 200, J, {}, lambda r: r.json()["comments"] == []),
    ("POST", "/api/comments", 400, J, {"json": {"photoId": "bad", "body": "x"}}, None),
    ("GET", "/api/profile", 401, J, {}, None),
    ("PUT", "/api/profile", 401, J, {"json": {}}, None),
    ("GET", "/api/my-photos", 401, J, {}, None),
    ("POST", "/api/photos", 401, J, {}, None),
    ("POST", "/api/analyze", 400, J, {"files": {"x": (None, "1")}}, None),
    ("POST", "/api/track", 400, J, {"data": "{}"}, None),
    ("GET", "/api/admin/accounts", 401, J, {}, None),
    ("PATCH", f"/api/admin/accounts/{ZERO}", 401, J, {"json": {}}, None),
    ("GET", "/api/admin/photos", 401, J, {}, None),
    ("PATCH", f"/api/admin/photos/{ZERO}", 401, J, {"json": {}}, None),
    ("DELETE", f"/api/admin/photos/{ZERO}", 401, J, {}, None),
    ("GET", "/api/admin/analytics?days=7", 401, J, {}, None),
    ("GET", "/api/photo-changes?since=bad", 400, J, {}, None),
    ("GET", "/api/photo-changes?since=" + time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - 86400)), 200, J, {},
     lambda r: isinstance(r.json()["photos"], list)),
    ("GET", "/api/does-not-exist", 404, J, {}, None),
] + [("GET", p, 200, H, {}, None) for p in (
    "/", "/about", "/contribute", "/upload", "/login", "/signup", "/profile", "/admin", "/admin/photos",
    "/admin/analytics", "/cities", "/decades", "/themes", "/topics", "/contributors", "/city/casablanca",
    "/city/casablanca?page=2", "/decade/1950s", "/fr", "/ar", "/fr/upload", "/ar/profile", "/fr/cities")] + [
    ("GET", "/sitemap.xml", 200, "xml", {}, None), ("GET", "/robots.txt", 200, "plain", {}, None),
    ("GET", "/llms.txt", 200, "plain", {}, None), ("GET", "/en/cities", 307, "", {}, None),
    ("GET", "/cities/", 308, "", {}, None), ("GET", "/no-such-page", 404, H, {}, None)]


def fetch(method, url, **kw):
    """Retry a dropped connection (office network, 23 Dec: google.com was cut too), never a wrong answer."""
    for wait in (2, 4, 8, None):
        try:
            return requests.request(method, url, **kw)
        except requests.ConnectionError:
            if wait is None:
                raise
            time.sleep(wait)


def run(c):
    method, path, want, kind, kw, extra = c
    try:
        r = fetch(method, BASE + path, headers=UA, timeout=40, allow_redirects=False, **kw)
        ct = r.headers.get("content-type", "")
        ok = r.status_code == want and kind in ct and (extra is None or extra(r))
        return ok, f"{r.status_code} (want {want}) {ct[:24]} {method} {path}" + ("" if ok else " | " + r.text[:140])
    except Exception as e:
        return False, f"{type(e).__name__} {method} {path}"


with cf.ThreadPoolExecutor(4) as ex:
    res = list(ex.map(run, CHECKS))
for ok, line in res:
    print("PASS" if ok else "FAIL", line)
bad = sum(not ok for ok, _ in res)
print(f"{len(res) - bad} of {len(res)} pass on {BASE}")
sys.exit(1 if bad else 0)
