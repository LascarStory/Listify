import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Share links are secrets: never leak their path to other origins.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  // The container image is built as a small self-contained server (see Dockerfile).
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  headers: () =>
    Promise.resolve([
      { source: "/:path*", headers: securityHeaders },
      // Browsers must always check for a newer worker.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ]),
};

export default createNextIntlPlugin()(nextConfig);
