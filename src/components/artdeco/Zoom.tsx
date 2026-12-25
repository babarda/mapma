"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Full-screen photo view. Any <a data-zoom href="photo.jpg" data-cap="..."> inside
// opens here; without JavaScript the link opens the photo itself.
type Item = { src: string; cap: string };

export default function Zoom({
  children,
  labels,
}: {
  children: React.ReactNode;
  labels: { close: string; prev: string; next: string };
}) {
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [at, setAt] = useState(0);
  const [cap, setCap] = useState<string | null>(null);

  const step = useCallback(
    (d: number) => {
      setCap(null);
      setAt((i) => (items.length ? (i + d + items.length) % items.length : 0));
    },
    [items.length],
  );

  function onClick(e: React.MouseEvent) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-zoom]");
    if (!a || !root.current) return;
    e.preventDefault();
    const list: Item[] = [];
    root.current.querySelectorAll<HTMLAnchorElement>("a[data-zoom]").forEach((x) => {
      const src = x.getAttribute("href") || "";
      if (!list.some((i) => i.src === src)) list.push({ src, cap: x.dataset.cap || "" });
    });
    setItems(list);
    setAt(Math.max(0, list.findIndex((i) => i.src === a.getAttribute("href"))));
    setCap(a.dataset.cap || null);
    dialog.current?.showModal();
  }

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    d.addEventListener("keydown", onKey);
    return () => d.removeEventListener("keydown", onKey);
  }, [step]);

  const item = items[at];
  const close = () => dialog.current?.close();
  return (
    <div ref={root} onClick={onClick}>
      {children}
      <dialog ref={dialog} className="ad-zoom" aria-label={cap ?? item?.cap}>
        {item && (
          <div className="ad-zoom-in" onClick={(e) => e.target === e.currentTarget && close()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.src} alt={cap ?? item.cap} onClick={close} />
            <div className="ad-zoom-bar">
              <p lang="fr">{cap ?? item.cap}</p>
              <div>
                <button type="button" onClick={() => step(-1)}>{labels.prev}</button>
                <span>{`${at + 1} / ${items.length}`}</span>
                <button type="button" onClick={() => step(1)}>{labels.next}</button>
                <button type="button" onClick={close}>{labels.close}</button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
