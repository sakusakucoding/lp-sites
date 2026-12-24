import { History } from "@/ui/history";
import { OpenForm } from "@/ui/open-form";

export default function TopPage() {
  return (
    <main className="top">
      <div className="lanyard" aria-hidden="true"><i /><i /></div>
      <section className="top-badge">
        <span className="slot" aria-hidden="true" />
        <h1>イベント参加者ポータル</h1>
        <p>案内に書かれているイベントIDを入力してください。</p>
        <OpenForm />
      </section>
      <History />
    </main>
  );
}
