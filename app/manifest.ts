import type { MetadataRoute } from "next";

const APP_ORIGIN = "https://www.truz.dev";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${APP_ORIGIN}/`,
    name: "Truz",
    short_name: "Truz",
    description: "努力と挑戦を記録・共有するSNS",
    start_url: `${APP_ORIGIN}/`,
    scope: `${APP_ORIGIN}/`,
    display: "standalone",
    background_color: "#0b0b0b",
    theme_color: "#0b0b0b",
    lang: "ja",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
