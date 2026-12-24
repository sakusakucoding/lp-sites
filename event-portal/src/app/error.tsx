"use client";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="message">
      <h1>読み込めませんでした</h1>
      <p>電波の良いところで、もう一度お試しください。</p>
      <button type="button" className="btn" onClick={retry}>読み込み直す</button>
    </main>
  );
}
