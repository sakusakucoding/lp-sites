import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://yarukoto-alpha.vercel.app"),
  openGraph: { title: "やることカレンダー", description: "むすめのやることカレンダー", siteName: "やることカレンダー", type: "website", locale: "ja_JP" },
  title: { default: "やることカレンダー", template: "%s | やることカレンダー" },
  description: "むすめのやることカレンダー",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "やること", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff3c4" },
    { media: "(prefers-color-scheme: dark)", color: "#2a1636" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@500;700;900&display=swap" rel="stylesheet" />
      </head>
      <body>
        {/* ホーム画面から開いたときだけ、最初にロゴ（アイコン＋YARUKOTO）を少し見せる */}
        <div className="splash" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-full.webp" alt="" width={618} height={607} />
        </div>
        {children}
      </body>
    </html>
  );
}
