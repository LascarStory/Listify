// Shows a plain page when a screen cannot be loaded because the device is offline.
// Changes made while a trip is open are kept and retried by the page itself.

const COPY = {
  ko: {
    title: "인터넷에 연결되어 있지 않습니다",
    body: "저장하지 못한 변경은 이 기기에 남아 있다가, 연결된 뒤 모임을 다시 열면 전송됩니다.",
    retry: "다시 시도",
  },
  en: {
    title: "You are offline",
    body: "Changes that were not saved stay on this device and are sent when you open the trip again with a connection.",
    retry: "Try again",
  },
};

function offlinePage() {
  const lang = self.navigator.language.toLowerCase().startsWith("ko") ? "ko" : "en";
  const copy = COPY[lang];
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${copy.title}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
    font: 16px/1.6 system-ui, sans-serif; background: light-dark(#e6f0ee, #0c1f20);
    color: light-dark(#0f2f31, #e8f3f1); }
  main { max-width: 28rem; }
  h1 { font-size: 1.375rem; line-height: 1.3; margin: 0 0 8px; }
  p { margin: 0 0 24px; }
  a { display: inline-block; padding: 10px 18px; border-radius: 10px; font-weight: 600;
    text-decoration: none; background: light-dark(#f26b2c, #ff8a4f); color: light-dark(#0f2f31, #0c1f20); }
</style>
</head>
<body><main><h1>${copy.title}</h1><p>${copy.body}</p><a href="">${copy.retry}</a></main></body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "Cache-Control": "no-store",
    },
  });
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => offlinePage()));
});
