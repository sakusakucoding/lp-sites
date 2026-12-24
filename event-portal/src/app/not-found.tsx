import Link from "next/link";

export default function NotFound() {
  return (
    <main className="message">
      <h1>ページが見つかりません</h1>
      <p>イベントIDが違うか、公開が終わっている可能性があります。</p>
      <Link href="/" className="btn">イベントIDを入力する</Link>
    </main>
  );
}
