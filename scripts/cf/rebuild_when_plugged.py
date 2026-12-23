"""Wait for the charger and enough disk, then run rebuild_site.py --no-deploy.

Author: Badr Abardazzou

  py -3 -u -X utf8 scripts/cf/rebuild_when_plugged.py

The build takes about 3 h, too long for the battery. Publishes nothing.
"""
import ctypes, shutil, subprocess, sys, time
from pathlib import Path


class Power(ctypes.Structure):
    _fields_ = [("ac", ctypes.c_ubyte), ("flag", ctypes.c_ubyte), ("pct", ctypes.c_ubyte),
                ("saver", ctypes.c_ubyte), ("life", ctypes.c_ulong), ("full", ctypes.c_ulong)]


def ready():
    p = Power()
    ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(p))
    free = shutil.disk_usage("C:/").free / 2**30
    return p.ac == 1 and free > 4, f"charger {p.ac}, battery {p.pct} %, C: {free:.1f} GB free"


last = None
while True:
    ok, text = ready()
    if ok:
        break
    if last is None or time.time() - last > 3600:
        print(time.strftime("%H:%M"), "waiting:", text, flush=True)
        last = time.time()
    time.sleep(60)
print(time.strftime("%H:%M"), "start:", text, flush=True)
sys.exit(subprocess.run([sys.executable, "-u", "-X", "utf8",
                         str(Path(__file__).with_name("rebuild_site.py")), "--no-deploy"],
                        creationflags=subprocess.BELOW_NORMAL_PRIORITY_CLASS).returncode)
