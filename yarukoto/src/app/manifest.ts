import type { MetadataRoute } from "next";

// スマホの「ホーム画面に追加」で、アプリのように開けるようにする
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "やることカレンダー",
    short_name: "やること",
    start_url: "/",
    display: "standalone",
    background_color: "#f9f8f4",
    theme_color: "#ff5c8a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
