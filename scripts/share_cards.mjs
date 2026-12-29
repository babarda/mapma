// Share cards, 1200 x 630, one per language: the home page, the Art deco
// section and each of its buildings. Written to public/og/<name>-<lang>.jpg.
// Names come from content/art-deco, so a renamed building only needs a rerun:
//   node scripts/share_cards.mjs
// Uses headless Edge (Windows). Photos are shown as they are, never recoloured.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, "content/art-deco", f), "utf-8"));
const photo = (n) => pathToFileURL(path.join(root, "public/images/art-deco", `${n}.jpg`)).href;
const LANGS = ["fr", "en", "ar"];
const words = { en: read("map.en.json"), ar: read("map.ar.json") };
const SECTION = { fr: "Casablanca Art déco", en: "Art Deco Casablanca", ar: "الدار البيضاء آرت ديكو" };
const HOME = {
  fr: ["Le Maroc d’autrefois en photographies", "La mémoire photographique du Maroc"],
  en: ["The Morocco of the past in photographs", "Morocco’s Photographic Memory"],
  ar: ["مغرب الأمس في صور", "ذاكرة المغرب الفوتوغرافية"],
};
// Jemaa el-Fna and the Koutoubia about 1930, Walter Mittelholzer, public domain.
const HOME_PHOTO = "https://pub-7f195e701c984df1887ef33cdd66bf71.r2.dev/photos/57717a36-cbd0-4a79-9c0a-eabee3faee74.jpg";
// Part of the photo kept in the frame, when the middle is not the best one.
const POS = { "sacre-coeur": "50% 6%", bendahan: "50% 25%", "levy-bendayan": "50% 0%", maret: "50% 35%", vox: "50% 30%", "moretti-milone": "50% 20%", rialto: "50% 40%" };

// Closer crop: leaves out the printed caption of Assayag and the paper edge of Bendahan.
const SIZE = { assayag: "auto 109%", bendahan: "107% auto" };
// Names stay whole at the end of a line.
const NB = "\u00a0";
const whole = (s) => s.replace("El Glaoui", `El${NB}Glaoui`).replace(/(\p{L})-(\p{L})/gu, "$1\u2011$2").replace("آرت ديكو", `آرت${NB}ديكو`);

const cards = [];
for (const lang of LANGS) {
  cards.push({ file: `home-${lang}`, lang, title: whole(HOME[lang][0]), sub: HOME[lang][1], img: [HOME_PHOTO], pos: ["50% 50%"], size: [] });
  cards.push({ file: `art-deco-${lang}`, lang, title: whole(SECTION[lang]), sub: "", img: ["assayag", "rialto_nuit", "sacre"].map(photo), pos: ["45% 0%", "50% 40%", "50% 6%"], size: [SIZE.assayag] });
  for (const slug of read("index.json").buildings) {
    const b = read(`${slug}.json`);
    cards.push({ file: `${slug}-${lang}`, lang, title: whole(words[lang]?.items[slug]?.name ?? b.name), sub: SECTION[lang], img: [photo(b.lead.img)], pos: [slug === "assayag" ? "50% 0%" : POS[slug] ?? "50% 50%"], size: [SIZE[slug]] });
  }
}

const html = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poiret+One&family=Josefin+Sans:wght@400;600&family=Noto+Naskh+Arabic:wght@400;600&display=block">
<style>
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#f5efe4}
.c{display:flex;width:1200px;height:630px}
.p{flex:0 0 640px;display:flex;gap:6px}.p i{flex:1;background-size:cover}
.t{flex:1;position:relative;display:flex;flex-direction:column;justify-content:center;padding:0 60px;color:#2b231b}
.t::before{content:"";position:absolute;inset:26px;border:1.5px solid #c0a98d}
h1{font:400 66px/1.08 "Poiret One";margin:0;-webkit-text-stroke:1px #2b231b}
h1,p{text-wrap:balance}p{font:400 30px/1.3 "Josefin Sans";margin:24px 0 0;color:#5d4c3b}
b{position:absolute;bottom:58px;inset-inline-start:60px;font:600 27px/1 "Josefin Sans";letter-spacing:7px}
[lang=ar] h1{font:600 62px/1.45 "Noto Naskh Arabic";-webkit-text-stroke:0}[lang=ar] p{font:400 32px/1.5 "Noto Naskh Arabic"}
</style><body><script>
const cards=${JSON.stringify(cards)};
async function show(n){const c=cards[n];
 document.body.innerHTML='<div class="c" lang="'+c.lang+'" dir="'+(c.lang==="ar"?"rtl":"ltr")+'"><div class="p"></div><div class="t"><h1></h1><p></p><b dir="ltr">MAPMA</b></div></div>';
 const $=(s)=>document.querySelector(s);$("h1").textContent=c.title;$("p").textContent=c.sub;
 for(const [k,u] of c.img.entries()){const im=new Image();im.src=u;await im.decode();const i=document.createElement("i");i.style.backgroundImage='url("'+u+'")';i.style.backgroundPosition=c.pos[k];if(c.size[k])i.style.backgroundSize=c.size[k];$(".p").append(i)}
 await document.fonts.ready;
 // long words: smaller letters until the title holds in the panel
 let s=c.lang==="ar"?62:66;const h=$("h1");while((h.scrollWidth>h.clientWidth||h.offsetHeight>290)&&s>34)h.style.fontSize=(--s)+"px";
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 return [...document.fonts].filter(f=>f.status==="loaded").length}
</script>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mapma-og-"));
fs.writeFileSync(path.join(tmp, "cards.html"), html);
const out = path.join(root, "public/og");
fs.mkdirSync(out, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--hide-scrollbars", "--no-first-run", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(tmp, "ud")}`, "about:blank"], { stdio: "ignore" });
const stop = (code) => {
  try {
    execFileSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {}
  process.exit(code);
};
setTimeout(() => (console.error("stuck, closed"), stop(1)), 90000).unref();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tab;
for (let i = 0; i < 80 && !tab; i++) {
  tab = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => null);
  if (!tab) await sleep(250);
}
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const wait = {};
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait[d.id]?.(d); };
const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
await cmd("Page.enable");
await cmd("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
await cmd("Page.navigate", { url: pathToFileURL(path.join(tmp, "cards.html")).href });
for (let i = 0; i < 120; i++) {
  const r = await cmd("Runtime.evaluate", { expression: 'typeof show==="function"&&document.fonts.size>0', returnByValue: true });
  if (r.result?.result?.value) break;
  await sleep(250);
}
for (let n = 0; n < cards.length; n++) {
  const r = await cmd("Runtime.evaluate", { expression: `show(${n})`, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails || !r.result.result.value) {
    console.error(cards[n].file, r.result.exceptionDetails?.exception?.description ?? "fonts not loaded");
    stop(1);
  }
  if (cards[n].lang === "ar") await sleep(120); // right-to-left cards repaint in two steps
  const shot = await cmd("Page.captureScreenshot", { format: "jpeg", quality: 86 });
  fs.writeFileSync(path.join(out, `${cards[n].file}.jpg`), Buffer.from(shot.result.data, "base64"));
}
console.log(`${cards.length} cards in public/og`);
stop(0);
