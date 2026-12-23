"""Fallback uploader for Cloudflare Pages: same API calls as `wrangler pages deploy`, in Python.

Author: Badr Abardazzou, 2026-12-22 (S5, wrangler stalls on the 13,493-file MAPMA upload).

Steps, copied from wrangler 4.176.2 (wrangler-dist/cli.js: createFileHasher, validate, upload, deploy):
  1. hash = blake3(base64(content) + extension without dot), first 32 hex
  2. GET  /accounts/{acc}/pages/projects/{project}/upload-token  -> JWT
  3. POST /pages/assets/check-missing (JWT)                       -> hashes to upload
  4. POST /pages/assets/upload (JWT), buckets <= 40 MiB raw and <= 1,000 files, 3 in parallel, retries
  5. POST /pages/assets/upsert-hashes (JWT)
  6. POST /accounts/{acc}/pages/projects/{project}/deployments (multipart: manifest, branch,
     _headers, _redirects, _routes.json, _worker.bundle)

The functions bundle is compiled by `wrangler pages functions build` (a local esbuild step, no
network, so it does not stall). --no-functions skips it.

Usage:
  py -3 pages_direct_upload.py --limit 200 --branch s5test
  py -3 pages_direct_upload.py --branch main          (full site, production; only on instruction)
Token: wrangler OAuth token from %APPDATA%/xdg.config/.wrangler/config/default.toml, never printed.
"""
import argparse
import re, base64, concurrent.futures as cf, json, mimetypes, os, pathlib, random, subprocess
import sys, tempfile, threading, time, tomllib, uuid

import requests
from blake3 import blake3

ACCOUNT = "574cfae56b0dcb94044df0dabdd14cde"
PROJECT = "mapma"
API = "https://api.cloudflare.com/client/v4"
BUILD = pathlib.Path(r"C:/Users/BadrABARDAZZOU/AppData/Local/mapma-build")
MAPMA = pathlib.Path(__file__).resolve().parents[2]
NODE = pathlib.Path(r"C:/Users/BadrABARDAZZOU/nodejs/node.exe")
NPX = pathlib.Path(os.environ.get("LOCALAPPDATA", "")) / "npm-cache" / "_npx"

MAX_BUCKET_BYTES = 40 * 1024 * 1024      # wrangler MAX_BUCKET_SIZE 41943040 (raw bytes, before base64)
MAX_BUCKET_FILES = 1000                  # wrangler MAX_BUCKET_FILE_COUNT on Windows
MAX_FILE_BYTES = 25 * 1024 * 1024        # Pages per-file limit
IGNORE_TOP = {"_worker.js", "_redirects", "_headers", "_routes.json", "functions", ".wrangler"}
IGNORE_ANY = {".DS_Store", "node_modules", ".git"}
# mime v3 types for the extensions in the MAPMA export; anything else falls back to mimetypes.
MIME = {"html": "text/html", "txt": "text/plain", "js": "application/javascript", "mjs": "application/javascript",
        "css": "text/css", "json": "application/json", "xml": "application/xml", "svg": "image/svg+xml",
        "woff2": "font/woff2", "woff": "font/woff", "png": "image/png", "jpg": "image/jpeg",
        "jpeg": "image/jpeg", "webp": "image/webp", "ico": "image/vnd.microsoft.icon", "map": "application/json"}


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def oauth_token():
    p = pathlib.Path(os.environ.get("APPDATA", "")) / "xdg.config" / ".wrangler" / "config" / "default.toml"
    d = tomllib.loads(p.read_text(encoding="utf-8"))
    exp = d.get("expiration_time", "")
    soon = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() + 600))
    if exp and exp < soon:
        w = find_wrangler()
        if w and NODE.exists():
            subprocess.run([str(NODE), str(w), "whoami"], capture_output=True, timeout=900,
                           env=dict(os.environ, WRANGLER_SEND_METRICS="false"))
            d = tomllib.loads(p.read_text(encoding="utf-8"))
            log(f"OAuth token refreshed, valid until {d.get('expiration_time')}")
    return d["oauth_token"]


def api(method, path, token, **kw):
    timeout = kw.pop("timeout", 120)
    for attempt in range(5):
        try:
            r = requests.request(method, API + path, headers={"Authorization": "Bearer " + token},
                                 timeout=timeout, **kw)
            j = r.json()
            if r.ok and j.get("success"):
                return j["result"]
            err = j.get("errors")
            if r.status_code < 500 and r.status_code != 429:
                raise SystemExit(f"{method} {path} failed {r.status_code}: {err}")
            log(f"{method} {path} {r.status_code} {err}, retry {attempt + 1}")
        except (requests.RequestException, ValueError) as e:
            log(f"{method} {path} error {type(e).__name__}, retry {attempt + 1}")
        time.sleep(2 ** attempt)
    raise SystemExit(f"{method} {path} failed after 5 attempts")


def walk(root):
    files = []
    for dirpath, dirs, names in os.walk(root):
        rel_dir = pathlib.Path(dirpath).relative_to(root)
        dirs[:] = [d for d in dirs if d not in IGNORE_ANY and not (rel_dir == pathlib.Path(".") and d in IGNORE_TOP)]
        for n in names:
            if n in IGNORE_ANY or (rel_dir == pathlib.Path(".") and n in IGNORE_TOP):
                continue
            p = pathlib.Path(dirpath) / n
            if p.is_symlink():
                continue
            files.append(p)
    files.sort()
    return files


def hash_file(p):
    data = p.read_bytes()
    ext = p.suffix[1:] if p.suffix else ""
    h = blake3(base64.b64encode(data) + ext.encode()).hexdigest()[:32]
    return h, len(data)


def content_type(name):
    ext = pathlib.PurePosixPath(name).suffix[1:].lower()
    return MIME.get(ext) or mimetypes.guess_type(name)[0] or "application/octet-stream"


class Jwt:
    def __init__(self, token):
        self.token, self.lock = token, threading.Lock()
        self.refresh()

    def refresh(self):
        with self.lock:
            self.token = oauth_token()
            self.value = api("GET", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/upload-token", self.token)["jwt"]
            payload = self.value.split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
            self.exp = claims.get("exp", time.time() + 300)
            self.max_files = claims.get("max_file_count_allowed", 20000)

    def get(self):
        if time.time() > self.exp - 60:
            self.refresh()
        return self.value


def jwt_post(jwt, path, body, timeout=300):
    """POST with the upload JWT. Retries 14 times with backoff (waits up to 60 s each, about 9 min of network cut), refreshes the JWT on 8000013 or expiry."""
    last = None
    for attempt in range(15):
        try:
            r = requests.post(API + path, data=body, timeout=timeout,
                              headers={"Authorization": "Bearer " + jwt.get(), "Content-Type": "application/json"})
            j = r.json()
            if r.ok and j.get("success"):
                return j.get("result")
            last = f"{r.status_code} {j.get('errors')}"
            if any(e.get("code") == 8000013 for e in j.get("errors") or []):
                jwt.refresh()
        except (requests.RequestException, ValueError) as e:
            last = type(e).__name__
        if attempt < 14:
            time.sleep(min(60, 2 ** attempt) + random.random())
    raise RuntimeError(f"POST {path} failed: {last}")


def make_buckets(files):
    """Largest first, spread round robin over 3 buckets like wrangler; a new bucket when none fits."""
    buckets = [{"files": [], "left": MAX_BUCKET_BYTES} for _ in range(3)]
    for i, f in enumerate(sorted(files, key=lambda f: -f["size"])):
        for k in range(len(buckets)):
            b = buckets[(k + i) % len(buckets)]
            if b["left"] >= f["size"] and len(b["files"]) < MAX_BUCKET_FILES:
                b["files"].append(f)
                b["left"] -= f["size"]
                break
        else:
            buckets.append({"files": [f], "left": MAX_BUCKET_BYTES - f["size"]})
    return [b["files"] for b in buckets if b["files"]]


def find_wrangler():
    cands = sorted(NPX.glob("*/node_modules/wrangler/bin/wrangler.js"),
                   key=lambda p: json.loads((p.parents[1] / "package.json").read_text())["version"].split("."),
                   reverse=True)
    return cands[0] if cands else None


def build_functions(functions_dir, out_dir, tmp):
    w = find_wrangler()
    if not w or not NODE.exists():
        return None, "wrangler or node not found"
    tmp = pathlib.Path(tmp)
    cmd = [str(NODE), str(w), "pages", "functions", "build", str(functions_dir),
           "--outdir", str(tmp / "fn"), "--output-routes-path", str(tmp / "routes.json"), "--build-output-directory", str(out_dir)]
    # --outdir gives the plain ES module (fn/index.js). --outfile gives an already packed multipart
    # bundle; packing that again made Cloudflare fail with "SyntaxError at worker.mjs:1:4" (22 Dec).
    module = tmp / "fn" / "index.js"
    env = dict(os.environ, WRANGLER_HIDE_BANNER="true", WRANGLER_SEND_METRICS="false")
    r = subprocess.run(cmd, cwd=str(functions_dir.parent), capture_output=True, text=True, env=env, timeout=1800)
    if r.returncode != 0 or not module.exists():
        return None, "functions build failed: " + (r.stderr or r.stdout)[-400:]
    if module.read_bytes()[:2] == b"--":
        return None, "functions build gave a multipart bundle, not a module"
    return {"worker": module.read_bytes(),
            "routes": (tmp / "routes.json").read_bytes() if (tmp / "routes.json").exists() else None}, "built"


def read_built(folder):
    """Functions built beforehand (wrangler pages functions build --outdir <folder>/fn). Refused when older than a source."""
    d = pathlib.Path(folder)
    module, routes = d / "fn" / "index.js", d / "routes.json"
    if not module.exists() or module.read_bytes()[:2] == b"--":
        return None, f"no usable module in {module}"
    newest = max(p.stat().st_mtime for p in (BUILD / "functions").rglob("*.ts"))
    if module.stat().st_mtime < newest:
        return None, f"{module} is older than the functions source"
    return {"worker": module.read_bytes(), "routes": routes.read_bytes() if routes.exists() else None}, "read"


def worker_bundle(worker_js, config):
    """The `_worker.bundle` part: a multipart body with `metadata` and the ESM module, as wrangler makes it."""
    meta = {"main_module": "worker.mjs", "bindings": []}
    if config:
        for k, v in (config.get("vars") or {}).items():
            meta["bindings"].append({"type": "plain_text", "name": k, "text": v} if isinstance(v, str)
                                    else {"type": "json", "name": k, "json": v})
        for b in config.get("r2_buckets") or []:
            meta["bindings"].append({"type": "r2_bucket", "name": b["binding"], "bucket_name": b["bucket_name"]})
        for b in config.get("kv_namespaces") or []:
            meta["bindings"].append({"type": "kv_namespace", "name": b["binding"], "namespace_id": b["id"]})
        if config.get("compatibility_date"):
            meta["compatibility_date"] = config["compatibility_date"]
        if config.get("compatibility_flags"):
            meta["compatibility_flags"] = config["compatibility_flags"]
    else:
        del meta["bindings"]
    bnd = "----formdata-mapma-" + uuid.uuid4().hex
    parts = [
        f'--{bnd}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n'.encode() + json.dumps(meta).encode() + b"\r\n",
        f'--{bnd}\r\nContent-Disposition: form-data; name="worker.mjs"; filename="worker.mjs"\r\n'
        f'Content-Type: application/javascript+module\r\n\r\n'.encode() + worker_js + b"\r\n",
        f"--{bnd}--\r\n".encode(),
    ]
    return b"".join(parts)


def sync_bindings(config, env, token):
    """Put wrangler.toml vars, R2 buckets and compatibility settings on the Pages project.

    Pages reads bindings from the project settings, not from the bundle metadata: on 22 Dec the live API
    ran without IMAGES and GEMINI_MODEL. PATCH merges by name, so the secrets already set are kept."""
    path = f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}"
    before = set((api("GET", path, token)["deployment_configs"][env].get("env_vars") or {}))
    conf = {"env_vars": {k: {"type": "plain_text", "value": str(v)} for k, v in (config.get("vars") or {}).items()},
            "r2_buckets": {b["binding"]: {"name": b["bucket_name"]} for b in config.get("r2_buckets") or []}}
    for k in ("compatibility_date", "compatibility_flags"):
        if config.get(k):
            conf[k] = config[k]
    api("PATCH", path, token, json={"deployment_configs": {env: conf}})
    now = api("GET", path, token)["deployment_configs"][env]
    have, r2 = set(now.get("env_vars") or {}), set(now.get("r2_buckets") or {})
    missing = (before | set(conf["env_vars"])) - have | set(conf["r2_buckets"]) - r2
    if missing:
        sys.exit(f"stop: project settings miss {sorted(missing)}")
    log(f"{env} settings: {len(have)} variables, R2 {sorted(r2)}")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", default=str(BUILD / "out"))
    ap.add_argument("--branch", default="s5test")
    ap.add_argument("--limit", type=int, default=0, help="test: only the first N files (sorted by path)")
    ap.add_argument("--functions-dir", default=str(BUILD / "functions"))
    ap.add_argument("--config", default=str(MAPMA / "wrangler.toml"), help="wrangler.toml for bindings, '' for none")
    ap.add_argument("--built-functions", default="", help="folder holding fn/index.js and routes.json already built by wrangler")
    ap.add_argument("--no-functions", action="store_true")
    ap.add_argument("--skip-caching", action="store_true", help="upload every file, ignore check-missing")
    ap.add_argument("--commit-message", default="pages_direct_upload.py")
    ap.add_argument("--resume-log", default="", help="output of a run cut during the upload: its sent batches are registered, not sent again")
    ap.add_argument("--dry-run", action="store_true", help="hash and plan buckets, no network write")
    a = ap.parse_args()
    if a.branch == "main" and a.limit:
        sys.exit("refused: --limit with --branch main would publish a partial production site")

    root = pathlib.Path(a.dir)
    t0 = time.time()
    paths = walk(root)
    if a.limit:
        paths = paths[:a.limit]
    files = []
    # cold reads on this laptop are slow (antivirus scan per file), so hash in parallel
    # hash cache keyed by path, size and mtime: a rerun after a network drop skips the 10 to 16 min hashing
    cache_p = root.parent / "hash_cache.json"
    try:
        cache = json.loads(cache_p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}

    def hash_cached(p):
        st = p.stat()
        key = f"{p}|{st.st_size}|{st.st_mtime_ns}"
        if key in cache:
            return tuple(cache[key])
        r = hash_file(p)
        cache[key] = list(r)
        return r

    with cf.ThreadPoolExecutor(max_workers=24) as ex:
        hashed = list(ex.map(hash_cached, paths))
    cache_p.write_text(json.dumps(cache), encoding="utf-8")
    for i, (p, (h, size)) in enumerate(zip(paths, hashed)):
        if size > MAX_FILE_BYTES:
            sys.exit(f"{p} is over 25 MiB")
        name = p.relative_to(root).as_posix()
        files.append({"name": name, "path": p, "hash": h, "size": size, "ct": content_type(name)})
    total_mb = sum(f["size"] for f in files) / 1e6
    log(f"hashed {len(files)} files, {total_mb:.1f} MB, {time.time() - t0:.1f} s")

    token = oauth_token()
    jwt = Jwt(token)
    if len(files) > jwt.max_files:
        sys.exit(f"{len(files)} files over the plan limit {jwt.max_files}")

    t1 = time.time()
    all_hashes = sorted({f["hash"] for f in files})
    if a.skip_caching:
        missing = set(all_hashes)
    else:
        missing = set()
        for i in range(0, len(all_hashes), 5000):
            missing |= set(jwt_post(jwt, "/pages/assets/check-missing",
                                    json.dumps({"hashes": all_hashes[i:i + 5000]})))
    if a.resume_log:
        # batches a cut run reported as sent, planned again from the same full list
        plan, have = [], set()
        for f in files:
            if f["hash"] in missing and f["hash"] not in have:
                have.add(f["hash"])
                plan.append(f)
        sent = re.findall(r" batch (\d+)/(\d+): (\d+) files", pathlib.Path(a.resume_log).read_text(encoding="utf-8", errors="replace"))
        planned = make_buckets(plan)
        for i, n, count in sent:
            b = planned[int(i) - 1]
            if int(n) != len(planned) or int(count) != len(b):
                sys.exit("stop: the log does not match this export")
            hs = [f["hash"] for f in b]
            jwt_post(jwt, "/pages/assets/upsert-hashes", json.dumps({"hashes": hs}))
            missing -= set(hs)
        log(f"resume: {len(sent)} batches of the cut run registered")
    seen, todo = set(), []
    for f in files:
        if f["hash"] in missing and f["hash"] not in seen:
            seen.add(f["hash"])
            todo.append(f)
    buckets = make_buckets(todo)
    log(f"check-missing: {len(missing)} of {len(all_hashes)} hashes to upload, {len(buckets)} batches, "
        f"{time.time() - t1:.1f} s")
    if a.dry_run:
        return

    done = {"files": len(files) - len(todo), "batches": 0}
    lock = threading.Lock()
    timings = []

    def send(idx, bucket):
        tb = time.time()
        body = json.dumps([{"key": f["hash"], "value": base64.b64encode(f["path"].read_bytes()).decode(),
                            "metadata": {"contentType": f["ct"]}, "base64": True} for f in bucket])
        jwt_post(jwt, "/pages/assets/upload", body, timeout=600)
        # registered at once: check-missing ignores an uploaded file until then, so a
        # run cut at batch 20 of 25 had to send everything again (23 Dec)
        jwt_post(jwt, "/pages/assets/upsert-hashes", json.dumps({"hashes": [f["hash"] for f in bucket]}))
        dt = time.time() - tb
        mb = sum(f["size"] for f in bucket) / 1e6
        with lock:
            done["files"] += len(bucket)
            done["batches"] += 1
            timings.append(dt)
            log(f"batch {idx + 1}/{len(buckets)}: {len(bucket)} files, {mb:.1f} MB, {dt:.1f} s "
                f"({done['batches']}/{len(buckets)} batches, {done['files']}/{len(files)} files)")

    t2 = time.time()
    with cf.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(send, i, b) for i, b in enumerate(buckets)]
        for fu in cf.as_completed(futs):
            fu.result()
    log(f"upload done: {len(todo)} files in {time.time() - t2:.1f} s")

    try:
        for i in range(0, len(all_hashes), 5000):
            jwt_post(jwt, "/pages/assets/upsert-hashes", json.dumps({"hashes": all_hashes[i:i + 5000]}))
        log("upsert-hashes ok")
    except RuntimeError as e:
        log(f"warning: upsert-hashes failed ({e}); deployment still valid, next run re-uploads more")

    manifest = {"/" + f["name"]: f["hash"] for f in files}
    form = {"manifest": (None, json.dumps(manifest)), "branch": (None, a.branch),
            "commit_message": (None, a.commit_message[:384]), "commit_dirty": (None, "true")}
    for special in ("_headers", "_redirects"):
        sp = root / special
        if sp.exists():
            form[special] = (special, sp.read_bytes())
    fn_note = "functions skipped (--no-functions)"
    cfg = None
    fdir = pathlib.Path(a.functions_dir)
    if not a.no_functions and fdir.exists():
        with tempfile.TemporaryDirectory() as tmp:
            built, fn_note = read_built(a.built_functions) if a.built_functions else build_functions(fdir, root, tmp)
        if built:
            if a.config and pathlib.Path(a.config).exists():
                cfg = tomllib.loads(pathlib.Path(a.config).read_text(encoding="utf-8"))
            form["_worker.bundle"] = ("_worker.bundle", worker_bundle(built["worker"], cfg))
            routes = (root / "_routes.json").read_bytes() if (root / "_routes.json").exists() else built["routes"]
            if routes:
                form["_routes.json"] = ("_routes.json", routes)
            fn_note = f"functions bundle {len(built['worker'])} bytes, bindings from {a.config or 'none'}"
        else:
            sys.exit(f"stop: {fn_note} (rerun with --no-functions to deploy static only)")
    log(fn_note)

    token = oauth_token()  # re-read: the wrangler OAuth token lasts 1 h and a full upload can outlast it
    if "_worker.bundle" in form and cfg:
        sync_bindings(cfg, "production" if a.branch == "main" else "preview", token)
    r = None
    for attempt in range(3):
        try:
            r = requests.post(f"{API}/accounts/{ACCOUNT}/pages/projects/{PROJECT}/deployments",
                              headers={"Authorization": "Bearer " + token}, files=form, timeout=300)
            if r.ok:
                break
            log(f"deployment POST {r.status_code} {r.text[:300]}")
            if r.status_code < 500:
                sys.exit(1)
        except requests.RequestException as e:
            log(f"deployment POST error {type(e).__name__}")
        time.sleep(5 * (attempt + 1))
    res = r.json()["result"]
    dep_id, url = res["id"], res["url"]
    log(f"deployment {dep_id} created: {url} (branch {a.branch}, env {res.get('environment')})")

    for _ in range(60):
        d = api("GET", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/deployments/{dep_id}", token)
        st = d.get("latest_stage") or {}
        if st.get("status") in ("success", "failure", "canceled"):
            log(f"stage {st.get('name')}: {st.get('status')}")
            if st.get("status") != "success":
                logs = api("GET", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/deployments/{dep_id}/history/logs", token)
                for x in (logs.get("data") or [])[-10:]:
                    log("  " + str(x.get("line")))
                sys.exit(1)
            break
        time.sleep(5)
    aliases = d.get("aliases") or []
    if timings:
        log(f"batches: {len(timings)}, mean {sum(timings) / len(timings):.1f} s, max {max(timings):.1f} s")
    log(f"total {time.time() - t0:.1f} s; url {url}; aliases {aliases}")


if __name__ == "__main__":
    main()
