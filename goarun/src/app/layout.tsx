import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GOARUN", template: "%s | GOARUN" },
  description: "ランニングの記録とコーチ相談",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "GOARUN", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0f110c" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {children}
        <footer className="disclaimer">AIの助言は目安です。痛みや体調不良のときは休み、医療機関に相談してください。</footer>
      </body>
    </html>
  );
}
