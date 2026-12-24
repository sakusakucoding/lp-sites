import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AIFP｜ライフプランの試算",
  description: "質問に答えると、これからの収入と支出、教育費・家の予算・老後に必要な額がわかります。",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f6f4" }, { media: "(prefers-color-scheme: dark)", color: "#111614" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {children}
        <footer className="footer">概算による試算で、将来を保証するものではありません。回答はこの端末の中だけに保存されます。</footer>
      </body>
    </html>
  );
}
