"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { newId } from "@/trip/new-id";
import type { Snapshot } from "@/trip/snapshot";
import { TripStore } from "@/trip/store";

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const REOPEN_MS = 5_000;

/** Connects a trip to the server for as long as the component is mounted. */
export function useTripStore(initial: Snapshot) {
  const [store] = useState(
    () =>
      new TripStore(initial, {
        fetch: (input, init) => fetch(input, init),
        storage: typeof window === "undefined" ? null : browserStorage(),
        newId,
        now: () => new Date(),
        setTimeout: (run, ms) => window.setTimeout(run, ms),
      }),
  );
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  useEffect(() => {
    store.resume();

    const url = `/api/trips/${initial.trip.id}/events`;
    let events: EventSource | null = null;
    let reopen: number | undefined;

    const listen = () => {
      window.clearTimeout(reopen);
      if (events || document.visibilityState === "hidden") return;
      const source = (events = new EventSource(url));
      source.onmessage = (event) => store.noticeVersion(Number(event.data));
      // After a dropped connection we may have missed a message, so check on every (re)connect.
      source.onopen = () => void store.refresh();
      source.onerror = () => {
        // Browsers reconnect by themselves, except after an error page such as a proxy's 502.
        if (source.readyState !== EventSource.CLOSED || store.getState().ended) return;
        events = null;
        reopen = window.setTimeout(listen, REOPEN_MS);
      };
    };
    const stop = () => {
      window.clearTimeout(reopen);
      events?.close();
      events = null;
    };

    const wake = () => {
      // A hidden tab needs no updates, and browsers allow few open connections per server.
      if (document.visibilityState === "hidden") return stop();
      listen();
      store.wake();
    };
    listen();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stop();
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [store, initial.trip.id]);

  return { state, store };
}
