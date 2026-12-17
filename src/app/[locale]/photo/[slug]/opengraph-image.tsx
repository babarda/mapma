import { ImageResponse } from "next/og";

import { findPhotoBySlug } from "@/lib/archive";
import { yearText } from "@/lib/seo";

// Share card of one photograph (WhatsApp, Facebook, X): the photo itself with
// its title, city and year on a sepia band. Overrides the generic site card.
export const alt = "MAPMA photograph";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 86400;

export default async function Image({ params }: { params: { slug: string } }) {
  const photo = await findPhotoBySlug(params.slug);
  const title = photo?.title ?? "MAPMA";
  const y = photo ? yearText(photo) : null;
  const line = photo ? `${photo.city}${y ? ` · ${y}` : ""}` : "Morocco's Photographic Memory";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#241d16" }}>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo.imageUrl}
            alt=""
            width={1200}
            height={500}
            style={{ width: 1200, height: 500, objectFit: "cover" }}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flex: 1,
            padding: "0 48px",
            backgroundColor: "#f5efe4",
          }}
        >
          <div style={{ display: "flex", fontSize: 34, color: "#2b231b", lineHeight: 1.15 }}>
            {title.length > 80 ? `${title.slice(0, 77)}...` : title}
          </div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 22, color: "#75604a" }}>
            {`${line}  ·  mapma.org`}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
