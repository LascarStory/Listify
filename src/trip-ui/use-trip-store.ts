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

    const events = new EventSource(`/api/trips/${initial.trip.id}/events`);
    events.onmessage = (event) => store.noticeVersion(Number(event.data));
    // After a dropped connection we may have missed a message, so check on every (re)connect.
    events.onopen = () => void store.refresh();

    const wake = () => {
      if (document.visibilityState === "visible") store.wake();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      events.close();
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [store, initial.trip.id]);

  return { state, store };
}
