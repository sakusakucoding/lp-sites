import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AIFP｜ライフプランの試算",
    short_name: "AIFP",
    lang: "ja",
    start_url: "/",
    display: "standalone",
    background_color: "#ffdd4a",
    theme_color: "#ffdd4a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
