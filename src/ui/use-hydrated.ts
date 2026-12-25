"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False while the page is drawn on the server and on the first pass in the
 * browser, then true. For things only the browser knows: its time zone, today.
 */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
