// Browser-side replacement for the sharp pipeline that ran in
// src/app/api/photos/route.ts (Vercel). Cloudflare Pages Functions cannot run
// sharp, so the upload form builds both renditions before posting.
//
// Same output as the sharp code it replaces:
//   main:  .rotate().resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 82 })
//   thumb: .rotate().resize(400, 300, { fit: "cover" }).jpeg({ quality: 78 })
// .rotate() with no angle applies the EXIF orientation; createImageBitmap with
// imageOrientation "from-image" does the same. fit "cover" crops from the
// centre (sharp default position). JPEG has no alpha: sharp flattens on
// black, so the canvas is filled black first to match.

export const MAIN_MAX_WIDTH = 1600;
export const MAIN_QUALITY = 0.82;
export const THUMB_WIDTH = 400;
export const THUMB_HEIGHT = 300;
export const THUMB_QUALITY = 0.78;

export interface Renditions {
  main: Blob;
  thumb: Blob;
  mainWidth: number;
  mainHeight: number;
}

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Older engines reject the options bag; they apply EXIF orientation by default.
    return await createImageBitmap(file);
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))),
      "image/jpeg",
      quality,
    );
  });
}

function draw(
  canvas: HTMLCanvasElement,
  bmp: ImageBitmap,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}

/** Build the main (max 1600 px wide, q82) and thumb (400x300 cover, q78) JPEGs. */
export async function makeRenditions(file: Blob): Promise<Renditions> {
  const bmp = await decode(file);
  try {
    const W = bmp.width;
    const H = bmp.height;

    // Main: width 1600, height proportional, never enlarged.
    const mw = Math.min(W, MAIN_MAX_WIDTH);
    const mh = Math.max(1, Math.round((H * mw) / W));
    const mainCanvas = makeCanvas(mw, mh);
    draw(mainCanvas, bmp, 0, 0, W, H);
    const main = await toJpeg(mainCanvas, MAIN_QUALITY);

    // Thumb: 400x300, cover, centred crop.
    const scale = Math.max(THUMB_WIDTH / W, THUMB_HEIGHT / H);
    const sw = THUMB_WIDTH / scale;
    const sh = THUMB_HEIGHT / scale;
    const sx = (W - sw) / 2;
    const sy = (H - sh) / 2;
    const thumbCanvas = makeCanvas(THUMB_WIDTH, THUMB_HEIGHT);
    draw(thumbCanvas, bmp, sx, sy, sw, sh);
    const thumb = await toJpeg(thumbCanvas, THUMB_QUALITY);

    return { main, thumb, mainWidth: mw, mainHeight: mh };
  } finally {
    bmp.close();
  }
}
