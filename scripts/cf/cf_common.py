"""Shared Cloudflare helpers. Token order: MAPMA .secrets CF_API_TOKEN, then wrangler OAuth token.
The token is never printed."""
import json, os, pathlib, sys, tomllib, urllib.request, urllib.error

ACCOUNT = "574cfae56b0dcb94044df0dabdd14cde"
ZONE = "f98bfa7e3042fffbb21bbc0274f9ad8a"
PROJECT = "mapma"
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "review" / "cf_move_2026-12-22"
API = "https://api.cloudflare.com/client/v4"


def get_token():
    sec = ROOT / ".secrets"
    if sec.exists():
        for line in sec.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if line.startswith("CF_API_TOKEN") and "=" in line:
                v = line.split("=", 1)[1].strip().strip('"').strip("'")
                if v:
                    return v, ".secrets"
    p = pathlib.Path(os.environ.get("APPDATA", "")) / "xdg.config" / ".wrangler" / "config" / "default.toml"
    if p.exists():
        d = tomllib.loads(p.read_text(encoding="utf-8"))
        if d.get("oauth_token"):
            return d["oauth_token"], "wrangler"
    sys.exit("No Cloudflare token found (.secrets CF_API_TOKEN or wrangler login)")


def call(method, path, body=None, token=None):
    token = token or get_token()[0]
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"success": False, "errors": [{"message": raw[:200].decode(errors='ignore')}]}


def list_dns():
    out, page = [], 1
    while True:
        st, j = call("GET", f"/zones/{ZONE}/dns_records?per_page=100&page={page}")
        if not j.get("success"):
            sys.exit(f"DNS list failed {st}: {j.get('errors')}")
        out += j["result"]
        if page >= j["result_info"]["total_pages"]:
            return out
        page += 1
