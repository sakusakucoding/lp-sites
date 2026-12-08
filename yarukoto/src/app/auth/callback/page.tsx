import type { Metadata } from "next";
import { Callback } from "./callback";

export const metadata: Metadata = { title: "ログイン中…" };

// メールのリンクから戻ってくるページ。トークンは URL の # 以降にあり、サーバーには届かないのでブラウザで読み取って渡す
export default function AuthCallbackPage() {
  return <main className="app"><p className="sub center" style={{ marginTop: 60 }}><Callback /></p></main>;
}
