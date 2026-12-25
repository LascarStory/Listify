import type { Route } from "next";

/** The invite or continue link inside pasted text, as a path on this site. Null if there is none. */
export function linkPath(text: string, origin: string): Route | null {
  const url = /https?:\/\/\S+/.exec(text)?.[0];
  if (!url || !URL.canParse(url)) return null;
  const { origin: from, pathname } = new URL(url);
  return from === origin && /^\/[jr]\/[\w-]+$/.test(pathname) ? (pathname as Route) : null;
}
