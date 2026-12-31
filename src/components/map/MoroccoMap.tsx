"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapGL, {
  Marker,
  Popup,
  NavigationControl,
  type MapRef,
} from "react-map-gl/maplibre";
import Supercluster from "supercluster";
import { useTranslations } from "next-intl";
import "maplibre-gl/dist/maplibre-gl.css";

import type { Photo } from "@/lib/types";
import { getMapStyle, MOROCCO_FIT_BOUNDS } from "@/lib/mapStyle";
import { categoryKey, storyOf } from "@/lib/seo";
import { isPending } from "@/lib/pending";

type PointProps = { photoId: string };
type Cluster =
  | Supercluster.PointFeature<PointProps>
  | Supercluster.ClusterFeature<Supercluster.AnyProps>;

interface Props {
  photos: Photo[];
  /** Called when the visitor asks to open a photo's full detail view. */
  onOpenDetail?: (photo: Photo) => void;
  /** Called whenever a photo becomes the active selection on the map, so the
   *  rest of the page (e.g. the featured panel) can stay in sync. */
  onSelectPhoto?: (photo: Photo) => void;
  /** Fly to + select this photo. Re-triggered whenever `focusNonce` changes. */
  focusPhoto?: Photo | null;
  focusNonce?: number;
}

// A small framed thumbnail used for a single photo on the map.
function PhotoThumb({ photo }: { photo: Photo }) {
  return (
    <div className="cursor-pointer transition-transform hover:scale-110">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.thumbnailUrl}
        alt={photo.title}
        className="h-12 w-12 rounded-[3px] border-2 border-white object-cover shadow-frame"
      />
    </div>
  );
}

// A "stack of photos" thumbnail with a count badge to convey photo density.
function ClusterThumb({
  photo,
  count,
}: {
  photo: Photo | undefined;
  count: number;
}) {
  return (
    <div className="relative cursor-pointer transition-transform hover:scale-105">
      {/* stacked cards behind, to suggest "many photos here" */}
      <div className="absolute left-1.5 top-1.5 h-14 w-14 rounded-[3px] border-2 border-white bg-sepia-300 shadow-frame" />
      <div className="absolute left-0.5 top-0.5 h-14 w-14 rounded-[3px] border-2 border-white bg-sepia-200 shadow-frame" />
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.thumbnailUrl}
          alt=""
          className="relative h-14 w-14 rounded-[3px] border-2 border-white object-cover shadow-frame"
        />
      ) : (
        <div className="relative h-14 w-14 rounded-[3px] border-2 border-white bg-sepia-400 shadow-frame" />
      )}
      <span className="absolute -right-2 -top-2 min-w-[22px] rounded-full bg-sepia-800 px-1.5 py-0.5 text-center text-[11px] font-semibold text-parchment shadow">
        {count}
      </span>
    </div>
  );
}

// How far below the middle of the map a photo's point goes, so its popup (about
// 500 px tall with a source line, opening upward) fits above it. On a
// short map the point goes as low as it can while staying visible.
function popupDrop(mapHeight: number): number {
  const half = mapHeight / 2;
  return Math.max(0, Math.min(half - 16, Math.max(mapHeight * 0.22, 530 - half)));
}

function MoroccoMap({
  photos,
  onOpenDetail,
  onSelectPhoto,
  focusPhoto,
  focusNonce,
}: Props) {
  const t = useTranslations("Photo");
  const tcat = useTranslations("Categories");
  const mapRef = useRef<MapRef | null>(null);
  const [selected, setSelected] = useState<Photo | null>(null);
  // Cluster ids only mean something to the index that produced them, so the two
  // are stored together. Asking a newer index about an old id throws and takes
  // the whole page down, which is what happened on every filter change.
  const [view, setView] = useState<{
    index: Supercluster<PointProps>;
    clusters: Cluster[];
  } | null>(null);

  const byId = useMemo(() => {
    const m = new Map<string, Photo>();
    photos.forEach((p) => m.set(p.id, p));
    return m;
  }, [photos]);

  const index = useMemo(() => {
    const sc = new Supercluster<PointProps>({ radius: 60, maxZoom: 14 });
    sc.load(
      photos.filter((p) => !isPending(p)).map((p) => ({
        type: "Feature" as const,
        properties: { photoId: p.id },
        geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      })),
    );
    return sc;
  }, [photos]);

  const recompute = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const b = map.getBounds();
    const bbox: [number, number, number, number] = [
      b.getWest(),
      b.getSouth(),
      b.getEast(),
      b.getNorth(),
    ];
    const zoom = Math.round(map.getZoom());
    setView({ index, clusters: index.getClusters(bbox, zoom) });
  }, [index]);

  // Recompute when data changes (after the map is ready).
  useEffect(() => {
    recompute();
  }, [recompute]);

  const expandCluster = useCallback(
    (
      source: Supercluster<PointProps>,
      clusterId: number,
      lng: number,
      lat: number,
    ) => {
      const map = mapRef.current?.getMap();
      if (!map) return;
      const zoom = Math.min(source.getClusterExpansionZoom(clusterId), 16);
      map.easeTo({ center: [lng, lat], zoom, duration: 500 });
    },
    [],
  );

  // Open a photo's popup and pan so the point sits in the lower-middle of the
  // frame, leaving room above for the popup (which opens upward). Without this,
  // a marker near the top edge opens a popup that's clipped by the map frame.
  const openPhoto = useCallback(
    (photo: Photo) => {
      setSelected(photo);
      onSelectPhoto?.(photo);
      const map = mapRef.current?.getMap();
      if (!map) return;
      const point = map.project([photo.lng, photo.lat]);
      point.y -= popupDrop(map.getContainer().clientHeight);
      const center = map.unproject(point);
      map.easeTo({ center, duration: 400 });
    },
    [onSelectPhoto],
  );

  // Fly to a photo requested from outside (gallery / detail "Show on map").
  // Zooms in enough to break it out of any cluster, then opens its popup.
  const focusNow = useCallback(() => {
    if (!focusPhoto) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    setSelected(focusPhoto);
    map.easeTo({
      center: [focusPhoto.lng, focusPhoto.lat],
      zoom: Math.max(map.getZoom(), 13),
      // Same room above the point as openPhoto, or the popup is cut off.
      offset: [0, popupDrop(map.getContainer().clientHeight)],
      duration: 700,
    });
  }, [focusPhoto]);

  useEffect(() => {
    focusNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce]);

  // Photos go on the map as soon as the style is in. onLoad alone waits for
  // every tile, which left the map empty for 20 s on a slow line.
  const started = useRef(false);
  const start = () => {
    if (started.current || !mapRef.current) return;
    started.current = true;
    recompute();
    // A /?photo= link asks for its photo before the map exists.
    focusNow();
  };

  return (
    <MapGL
      ref={mapRef}
      initialViewState={{
        bounds: MOROCCO_FIT_BOUNDS,
        fitBoundsOptions: { padding: 24 },
      }}
      mapStyle={getMapStyle()}
      minZoom={3}
      maxZoom={17}
      onStyleData={start}
      onLoad={start}
      onMove={recompute}
      onClick={() => setSelected(null)}
      style={{ width: "100%", height: "100%" }}
    >
      <NavigationControl position="top-right" showCompass={false} />

      {view?.clusters.map((c) => {
        const [lng, lat] = c.geometry.coordinates as [number, number];

        if ("cluster" in c.properties && c.properties.cluster) {
          const clusterId = c.id as number;
          const count = c.properties.point_count as number;
          const leaf = view.index.getLeaves(clusterId, 1)[0];
          const photo = leaf ? byId.get(leaf.properties.photoId) : undefined;
          return (
            <Marker
              key={`cluster-${clusterId}`}
              longitude={lng}
              latitude={lat}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                expandCluster(view.index, clusterId, lng, lat);
              }}
            >
              <ClusterThumb photo={photo} count={count} />
            </Marker>
          );
        }

        const photo = byId.get((c.properties as PointProps).photoId);
        if (!photo) return null;
        return (
          <Marker
            key={photo.id}
            longitude={lng}
            latitude={lat}
            anchor="bottom"
            onClick={(e) => {
              e.originalEvent.stopPropagation();
              openPhoto(photo);
            }}
          >
            <PhotoThumb photo={photo} />
          </Marker>
        );
      })}

      {selected && (
        <Popup
          longitude={selected.lng}
          latitude={selected.lat}
          anchor="bottom"
          offset={20}
          maxWidth="280px"
          onClose={() => setSelected(null)}
          closeOnClick={false}
        >
          <article className="w-[260px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.thumbnailUrl}
              alt={selected.title}
              onClick={onOpenDetail ? () => onOpenDetail(selected) : undefined}
              className={`h-40 w-full object-cover ${onOpenDetail ? "cursor-zoom-in" : ""}`}
            />
            <div className="p-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-sepia-600">
                <span>
                  {selected.year != null
                    ? `${selected.yearApproximate ? `${t("circa")} ` : ""}${selected.year}`
                    : t("yearUnknown")}
                </span>
                <span aria-hidden>•</span>
                <span>{selected.city}</span>
              </div>
              <h3 className="mt-1 font-display text-base leading-snug text-ink">
                {selected.title}
              </h3>
              {storyOf(selected) && (
                <p className="mt-1 line-clamp-3 text-sm text-ink/70">
                  {storyOf(selected)}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {selected.categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-full bg-sepia-100 px-2 py-0.5 text-[11px] text-sepia-700"
                  >
                    {tcat(categoryKey(cat))}
                  </span>
                ))}
              </div>
              {selected.source && (
                <p className="mt-2 text-[11px] italic text-ink/50">
                  {t("source", { source: selected.source })}
                </p>
              )}
              {onOpenDetail && (
                <button
                  onClick={() => onOpenDetail(selected)}
                  className="mt-3 w-full rounded-full bg-sepia-700 px-3 py-1.5 text-xs font-medium text-parchment transition hover:bg-sepia-800"
                >
                  {t("viewDetails")}
                </button>
              )}
            </div>
          </article>
        </Popup>
      )}
    </MapGL>
  );
}

export default memo(MoroccoMap);
