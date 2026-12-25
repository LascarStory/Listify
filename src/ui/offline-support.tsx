"use client";

import { useEffect } from "react";

// Loaded with every page so that the browser's offer to install is not missed.
import "./install-prompt";

/** Installs the small worker that explains what happened when a page cannot load offline. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Not essential: without it the browser shows its own offline page.
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
