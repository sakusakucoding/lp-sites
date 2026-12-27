"use client";
import { Brand } from "./Brand.tsx";
import { isComplete, type Answers } from "../lib/answers.ts";
import { Quiz } from "./Quiz.tsx";
import { Results } from "./Results.tsx";
import { setAnswers, useAnswers, useSaveFailed } from "./store.ts";

export function App() {
  const a = useAnswers();
  const failed = useSaveFailed();
  if (!a) return <main className="page"><p className="sub">読み込んでいます…</p></main>;
  return (
    <>
      {failed && <p role="alert" className="warnbox">この端末に保存できませんでした。ページを閉じると回答が消えます。</p>}
      {a.done && isComplete(a) ? <Results a={a} /> : a.v.started ? <Quiz a={a} /> : <Intro />}
    </>
  );
}

function Intro() {
  return (
    <main className="page">
      <Brand large />
      <h1 className="h1">これからの暮らしに、いつ、いくら必要かを試算します</h1>
      <p>17問ほど（回答によって増減します）の質問に答えると、一生分の収入と支出を1年ごとの表にします。「わからない」を選んでも、平均的な数字で計算できます。</p>
      <div className="card">
        <h2 className="h2">わかること</h2>
        <ul className="list-disc pl-5">
          <li>教育費の合計と、いちばんかかる年</li>
          <li>家の予算の、無理のない額と上限額</li>
          <li>老後に必要な額と、今のペースでの過不足</li>
        </ul>
      </div>
      <button type="button" className="btn" onClick={() => setAnswers((x: Answers) => ({ ...x, v: { ...x.v, started: true } }))}>質問に答える</button>
      <p className="sub">回答はこの端末の中だけに保存し、外には送りません。会社員と会社役員の方が対象です。</p>
    </main>
  );
}
