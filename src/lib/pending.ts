import type { Photo } from "./types";

// A photo whose exact place is still unknown carries this tag. Its lat/lng is
// only the centre of its city, so it stays off the map markers and is listed on
// /a-localiser, where readers can say where it was taken. Badr Abardazzou, 2026-12-31.
export const PENDING_TAG = "Lieu à retrouver";

export function isPending(p: Pick<Photo, "tags">): boolean {
  return Array.isArray(p.tags) && p.tags.includes(PENDING_TAG);
}
