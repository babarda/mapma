import { getPlaces, placeFile, placeIndexFile } from "@/lib/places";

// The catalogue as files: index.json (every place, and the places of every
// photo) and <slug>.json (the whole series of a place, oldest first).
export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  const { list } = await getPlaces();
  return [{ file: "index.json" }, ...list.map((h) => ({ file: `${h.slug}.json` }))];
}

export async function GET(_: Request, { params }: { params: { file: string } }) {
  const slug = params.file.replace(/\.json$/, "");
  const data = slug === "index" ? await placeIndexFile() : await placeFile(slug);
  if (!data) return new Response("not found", { status: 404 });
  return Response.json(data);
}
