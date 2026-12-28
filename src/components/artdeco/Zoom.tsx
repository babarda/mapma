"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";

import type { ViewerItem } from "@/components/viewer/Viewer";
import { useBackToClose } from "@/components/viewer/useBackToClose";

const Viewer = dynamic(() => import("@/components/viewer/Viewer"), { ssr: false });

// Full-screen photo view. Any <a data-zoom href="photo.jpg" data-cap="..."> inside
// opens here; without JavaScript the link opens the photo itself.
export default function Zoom({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ items: ViewerItem[]; at: number } | null>(null);
  const close = useBackToClose(open !== null, () => setOpen(null));

  function onClick(e: React.MouseEvent) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-zoom]");
    if (!a || !root.current) return;
    e.preventDefault();
    const items: ViewerItem[] = [];
    root.current.querySelectorAll<HTMLAnchorElement>("a[data-zoom]").forEach((x) => {
      const src = x.getAttribute("href") || "";
      if (items.some((i) => i.src === src)) return;
      items.push({
        key: src,
        src,
        thumb: x.querySelector("img")?.currentSrc || undefined,
        // The caption of the link that was clicked wins over an earlier one.
        title: (src === a.getAttribute("href") ? a.dataset.cap : x.dataset.cap) || "",
      });
    });
    setOpen({ items, at: Math.max(0, items.findIndex((i) => i.src === a.getAttribute("href"))) });
  }

  return (
    <div ref={root} onClick={onClick}>
      {children}
      {open && (
        <Viewer
          items={open.items}
          at={open.at}
          lang="fr"
          onStep={(at) => setOpen((o) => (o ? { ...o, at } : o))}
          onClose={close}
        />
      )}
    </div>
  );
}
