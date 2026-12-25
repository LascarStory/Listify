"use client";

import "./globals.css";

/** Shown when even the page frame fails, so it cannot rely on translations being loaded. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ko">
      <body className="grid min-h-dvh place-items-center p-6 font-sans">
        <title>Listify</title>
        <main className="max-w-md">
          <h1 className="text-2xl font-extrabold">화면을 불러오지 못했습니다</h1>
          <p className="mt-2 text-ink-muted" lang="en">
            This screen could not be loaded.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 min-h-12 rounded-xl bg-accent-solid px-6 font-bold text-on-accent"
          >
            다시 시도 · Try again
          </button>
        </main>
      </body>
    </html>
  );
}
