"use client";

import { useCallback, useEffect, useRef } from "react";

// Makes the browser Back button (and the Android back gesture) close the viewer
// instead of leaving the page. For pages where the viewer has no address of its
// own; the map and the gallery give each photo its address themselves.
export function useBackToClose(open: boolean, onClosed: () => void) {
  const pushed = useRef(false);
  const done = useRef(onClosed);
  done.current = onClosed;

  useEffect(() => {
    if (!open) return;
    if (!pushed.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      pushed.current = true;
    }
    const onPop = () => {
      pushed.current = false;
      done.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  /** Close from the page: the history entry goes too, and onClosed runs. */
  return useCallback(() => {
    if (pushed.current) window.history.back();
    else done.current();
  }, []);
}
