"use client";

import { useSyncExternalStore } from "react";

/** Chromium's offer to install the page. Other browsers never send it. */
type InstallEvent = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallEvent | null) => {
  offer = next;
  for (const listener of listeners) listener();
};

// The offer comes once, soon after loading, so listen before any button is on screen.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    set(event as InstallEvent);
  });
  window.addEventListener("appinstalled", () => set(null));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Opens the browser's own install dialog, or null when it has not offered one. */
export function useInstallPrompt(): (() => void) | null {
  const current = useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  );
  if (!current) return null;
  return () => {
    // An offer can be used once. The browser sends a new one if it was dismissed.
    set(null);
    void current.prompt();
  };
}

const STANDALONE = "(display-mode: standalone)";

const watchStandalone = (listener: () => void) => {
  const query = window.matchMedia(STANDALONE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** True when running as an installed app. False on the server. */
export const useStandalone = () =>
  useSyncExternalStore(
    watchStandalone,
    () => window.matchMedia(STANDALONE).matches,
    () => false,
  );

export type InstallHelp = "insecure" | "ios" | "other";

/** Which instructions fit this browser when it cannot be asked to install by itself. */
export function installHelp(): InstallHelp {
  if (!window.isSecureContext) return "insecure";
  // iPads say they are Macs, but Macs have no touch screen.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "other";
}
