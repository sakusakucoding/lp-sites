import type { Metadata } from "next";
import { Callback } from "@/ui/admin/callback";

export const metadata: Metadata = { title: "ログイン中" };

// メールのリンクから戻ってくるページ。トークンは URL の # 以降にあってサーバーには届かないので、ブラウザで読み取って渡す
export default function CallbackPage() {
  return <main className="message"><Callback /></main>;
}
