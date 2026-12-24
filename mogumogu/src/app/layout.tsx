import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "もぐもぐ", template: "%s | もぐもぐ" },
  description: "食事の記録",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "もぐもぐ", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f5ef" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {children}
        <footer className="disclaimer">AIの数値は目安です。医療的な指導ではありません。</footer>
      </body>
    </html>
  );
}
