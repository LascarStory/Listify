import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getTranslations("Meta");
  return {
    name: "Listify",
    short_name: "Listify",
    description: t("description"),
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8f7",
    theme_color: "#0f5e5a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
