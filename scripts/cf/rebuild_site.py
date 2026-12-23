"""Rebuild every page of mapma.org on the laptop and publish it.

Author: Badr Abardazzou

  py -3 -u -X utf8 scripts/cf/rebuild_site.py            build, check, publish
  py -3 -u -X utf8 scripts/cf/rebuild_site.py --no-deploy   build and check only

Steps: copy the sources to the build folder, keep the current export as
out_prev, npm run build:static (2 workers), refuse a build with fewer photo
pages than the previous one, build the functions, publish, print the live id.
About 3 h of build plus the upload. One run at a time (lock file).
"""
import argparse, json, os, shutil, subprocess, sys, time
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
BUILD = Path(os.environ["LOCALAPPDATA"]) / "mapma-build"
LOCK = BUILD / "rebuild.lock"
NODE = Path.home() / "nodejs"
COPY_DIRS = ["src", "functions", "messages", "public", "scripts"]
COPY_FILES = ["package.json", "wrangler.toml", "postcss.config.mjs", "tailwind.config.ts"]


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def pages(out):
    f = out / "_meta" / "photo-slugs.json"
    return len(json.loads(f.read_text(encoding="utf-8"))) if f.exists() else 0


def run(cmd, env=None):
    log("run " + " ".join(str(c) for c in cmd[:4]))
    rc = subprocess.run([str(c) for c in cmd], cwd=BUILD, env=env).returncode
    if rc:
        raise SystemExit(f"FAILED rc {rc}: {cmd[1]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-deploy", action="store_true")
    a = ap.parse_args()
    try:
        fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise SystemExit(f"FAILED another rebuild holds {LOCK}")
    os.write(fd, str(os.getpid()).encode())
    os.close(fd)
    try:
        for d in COPY_DIRS:
            shutil.copytree(REPO / d, BUILD / d, dirs_exist_ok=True)
        for f in COPY_FILES:
            shutil.copy2(REPO / f, BUILD / f)
        log("sources copied")
        out, prev = BUILD / "out", BUILD / "out_prev"
        before = pages(out)
        if before:  # only a complete export replaces the rollback copy
            if prev.exists():
                shutil.rmtree(prev)
            out.rename(prev)
        # data cached by the previous build would hide the photos added since
        shutil.rmtree(BUILD / ".next" / "cache" / "fetch-cache", ignore_errors=True)
        env = {**os.environ, "PATH": f"{NODE};{os.environ['PATH']}"}
        run([NODE / "node.exe", "scripts/build-static.mjs"], env)
        after = pages(out)
        log(f"photo pages: {before} before, {after} now")
        if after < before * 0.98:
            raise SystemExit("FAILED fewer photo pages than before, not published")
        if a.no_deploy:
            log("DONE build only")
            return
        run([sys.executable, "-u", "-X", "utf8", REPO / "scripts/cf/pages_direct_upload.py",
             "--branch", "main", "--dir", out, "--functions-dir", BUILD / "functions"])
        log("DONE published")
    finally:
        LOCK.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
