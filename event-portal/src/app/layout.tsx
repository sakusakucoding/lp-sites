import type { Metadata, Viewport } from "next";
import "@fontsource/m-plus-rounded-1c/800.css";
import "@fontsource/biz-udpgothic/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "イベント参加者ポータル", template: "%s｜イベント参加者ポータル" },
  description: "イベントIDを入れると、開催概要・参加者・資料・チャットをまとめて見られます。",
  robots: { index: false, follow: false },
  formatDetection: { telephone: false, address: false, email: false, date: false },
};
export const viewport: Viewport = { themeColor: "#1b2350", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
