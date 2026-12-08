import type { MetadataRoute } from "next";

// スマホの「ホーム画面に追加」で、アプリのように開けるようにする
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "やることカレンダー",
    short_name: "やること",
    start_url: "/",
    display: "standalone",
    background_color: "#fff3c4",
    theme_color: "#ff5c8a",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
