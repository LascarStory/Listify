import type { MetadataRoute } from "next";
import { getLocale, getTranslations } from "next-intl/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [t, lang] = await Promise.all([getTranslations("Meta"), getLocale()]);
  return {
    id: "/",
    lang,
    name: "Listify",
    short_name: "Listify",
    description: t("description"),
    start_url: "/",
    display: "standalone",
    background_color: "#e6f0ee",
    theme_color: "#e6f0ee",
    categories: ["travel", "productivity"],
    // Shown in the install dialog on phones and computers.
    screenshots: [
      {
        src: "/screenshots/schedule.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
      },
      {
        src: "/screenshots/settle.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
      },
      {
        src: "/screenshots/desktop.png",
        sizes: "1280x800",
        type: "image/png",
        form_factor: "wide",
      },
    ],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
