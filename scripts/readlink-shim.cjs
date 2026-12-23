// Preloaded by scripts/build-static.mjs. On exFAT drives Node answers
// readlink() on a plain file with EISDIR instead of EINVAL, which breaks the
// webpack resolver. Map EISDIR to EINVAL ("not a link"), as other drives do.
const fs = require("fs");
const fix = (e) => {
  if (e && e.code === "EISDIR") {
    e.code = "EINVAL";
    e.errno = -4071;
  }
  return e;
};
const origSync = fs.readlinkSync;
fs.readlinkSync = function (...a) {
  try {
    return origSync.apply(this, a);
  } catch (e) {
    throw fix(e);
  }
};
const orig = fs.readlink;
fs.readlink = function (...a) {
  const cb = a[a.length - 1];
  if (typeof cb === "function") a[a.length - 1] = (e, r) => cb(fix(e), r);
  return orig.apply(this, a);
};
const origP = fs.promises.readlink;
fs.promises.readlink = async function (...a) {
  try {
    return await origP.apply(this, a);
  } catch (e) {
    throw fix(e);
  }
};
