"use client";
import { Brand } from "./Brand.tsx";
import { useMemo, useState } from "react";
import { buildPlan, QUESTIONS, visibleQuestions, type Answers, type Built } from "../lib/answers.ts";
import { bigExpenses, educationGoal, homeBudget, retirementGoal, TARGETS } from "../lib/goals.ts";
import { simulate, type Result } from "../lib/simulate.ts";
import type { ScenarioName } from "../lib/types.ts";
import { AssetChart } from "./Chart.tsx";
import { DataPanel, Details, Premises } from "./Settings.tsx";
import { PlanTable } from "./PlanTable.tsx";
import { SCENARIO_LABEL, yen, yenFine } from "./format.ts";
import { setAnswers } from "./store.ts";

const TABS = [["summary", "まとめ"], ["table", "表"], ["details", "詳しく"], ["premises", "前提"], ["data", "データ"]] as const;
type Tab = (typeof TABS)[number][0];
const NAMES: ScenarioName[] = ["good", "base", "bad"];

export function Results({ a }: { a: Answers }) {
  const [tab, setTab] = useState<Tab>("summary");
  const [real, setReal] = useState(true);
  const [scenario, setScenario] = useState<ScenarioName>("base");
  const built = useMemo(() => buildPlan(a), [a]);
  const results = useMemo(() => Object.fromEntries(NAMES.map((n) => [n, simulate(built.plan, built.scenarios[n])])) as Record<ScenarioName, Result>, [built]);
  const money = (
    <div className="segment" role="group" aria-label="金額の見せ方">
      <button type="button" aria-pressed={real} onClick={() => setReal(true)}>今の物価</button>
      <button type="button" aria-pressed={!real} onClick={() => setReal(false)}>将来の実額</button>
    </div>
  );
  return (
    <main className="page wide">
      <div className="row">
        <Brand />
        <button type="button" className="link" onClick={() => setAnswers((x) => ({ ...x, done: false, step: 0 }))}>回答を最初から見直す</button>
      </div>
      <Headline results={results} plan={built.plan} />
      <div className="tabs" role="tablist" aria-label="結果の表示">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="panel" onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="flex min-w-0 flex-col gap-5">
        {tab === "summary" && <>
          <Goals built={built} base={results.base} />
          <section className="card">
            <div className="row"><h2 className="h2">貯蓄残高の推移</h2>{money}</div>
            <AssetChart real={real} data={{ good: results.good.years, base: results.base.years, bad: results.bad.years }} />
            <p className="sub">3本は、物価・運用の利回り・給料や年金の伸びの前提を変えたものです。前提は「前提」で変えられます。</p>
          </section>
          <Big result={results.base} />
          <Notes a={a} built={built} result={results.base} toDetails={() => setTab("details")} />
          <AnswerList a={a} />
        </>}
        {tab === "table" && <>
          <div className="row">
            <div className="segment" role="group" aria-label="見通し">{NAMES.map((n) => <button key={n} type="button" aria-pressed={scenario === n} onClick={() => setScenario(n)}>{SCENARIO_LABEL[n]}</button>)}</div>
            {money}
          </div>
          <PlanTable years={results[scenario].years} real={real} childCount={built.plan.children.length} />
        </>}
        {tab === "details" && <Details a={a} built={built} />}
        {tab === "premises" && <Premises built={built} />}
        {tab === "data" && <DataPanel a={a} />}
      </div>
    </main>
  );
}

function Headline({ results, plan }: { results: Record<ScenarioName, Result>; plan: Built["plan"] }) {
  const age = (y?: number) => (y === undefined ? "" : `${y - plan.self.birthYear}歳（${y}年）`);
  const { base, bad } = results;
  const until = `${plan.spouse ? "2人とも" : ""}${plan.endAge ?? 95}歳になる`;
  if (base.shortageYear !== undefined)
    return <div className="flex flex-col gap-2"><h1 className="h1">今のままだと、{age(base.shortageYear)}で貯蓄が足りなくなる見込みです</h1><p className="sub">標準の見通しでの試算です。下の「老後にいくら必要？」に、足りない分を埋める方法を示しています。</p></div>;
  return (
    <div className="flex flex-col gap-2">
      <h1 className="h1">標準の見通しでは、{until}まで貯蓄が足りる見込みです</h1>
      <p className="sub">{bad.shortageYear !== undefined ? `ただし悲観の見通しでは、${age(bad.shortageYear)}で足りなくなります。` : "悲観の見通しでも、最後まで足ります。"}</p>
    </div>
  );
}

function Goals({ built, base }: { built: Built; base: Result }) {
  const { plan, scenarios, ratios, home, autoPrice } = built;
  const edu = useMemo(() => educationGoal(plan), [plan]);
  const budget = useMemo(() => home && {
    comfortable: homeBudget(plan, home, "comfortable", scenarios, ratios.comfortable),
    limit: homeBudget(plan, home, "limit", scenarios, ratios.limit),
  }, [plan, home, scenarios, ratios]);
  const old = useMemo(() => retirementGoal(plan, scenarios.base), [plan, scenarios]);
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const wanted = plan.housing.purchase?.price;
  const loanYear = base.years[0];
  const reason = (b: { reason: string }) => (b.reason === "ratio" ? "手取りに対する住居費の割合で決まっています" : b.reason === "assets" ? "生涯の貯蓄残高で決まっています" : "");
  return (
    <div className="figures">
      <section className="card">
        <h2 className="h2">教育費はいくらかかる？</h2>
        {plan.children.length === 0 ? <p className="sub">お子さんを追加すると計算します。</p> : <>
          <p className="big">{yen(edu.total)}</p>
          <p className="sub">これからかかる合計{edu.peak && `。いちばん多いのは${edu.peak.year}年の${yen(edu.peak.amount)}`}</p>
          <dl className="pairs">{edu.children.map((c, i) => <div key={i}><dt>第{i + 1}子{c.monthlySaving !== undefined && <span className="sub block">大学の分は毎月{yenFine(c.monthlySaving)}ずつ用意</span>}</dt><dd>{yen(c.total)}</dd></div>)}</dl>
        </>}
      </section>
      <section className="card">
        <h2 className="h2">家の予算はいくらまで？</h2>
        {!home || !budget ? <>
          <p className="big">{pct(loanYear.expense.housing / Math.max(1, loanYear.takeHome))}</p>
          <p className="sub">手取りに占める今の住居費（ローン・維持費）。目安は{pct(ratios.comfortable)}以内、上限は{pct(ratios.limit)}です。</p>
          {plan.housing.loan && <dl className="pairs"><div><dt>ローンが終わる年齢</dt><dd>{plan.startYear + Math.ceil(plan.housing.loan.years) - 1 - plan.self.birthYear}歳</dd></div></dl>}
        </> : budget.limit.price === undefined ? <>
          <p className="big">今の条件では難しい</p>
          <p className="sub">頭金や諸費用を払うと、生涯の貯蓄が最低ライン（生活費の{TARGETS.reserveMonths}か月分）を下回ります。生活費や働く年数を見直すと変わります。</p>
        </> : <>
          <p className="big">{budget.comfortable.price === undefined ? "余裕は少なめ" : yen(budget.comfortable.price)}</p>
          <p className="sub">{budget.comfortable.price === undefined ? "悲観の見通しでは、買うと貯蓄が足りなくなります。" : `無理のない額。${reason(budget.comfortable)}`}</p>
          <dl className="pairs">
            <div><dt>上限額<span className="sub block">標準の見通しで、住居費が手取りの{pct(ratios.limit)}以内</span></dt><dd>{yen(budget.limit.price)}</dd></div>
            {wanted !== undefined && <div><dt>この試算で使った価格<span className="sub block">{home.year}年に購入{autoPrice === "comfortable" ? "。無理のない額を当てはめ" : autoPrice === "limit" ? "。上限額を当てはめ" : ""}</span></dt><dd>{yen(wanted)}</dd></div>}
          </dl>
          {wanted !== undefined && wanted > budget.limit.price && <p className="warnbox">希望の価格は、上限額を{yen(wanted - budget.limit.price)}超えています。</p>}
          {wanted === undefined && <p className="sub">{home.year}年に金利{pct(home.rate)}・{home.years}年返済で買う場合の参考です。グラフと表には入っていません。</p>}
        </>}
      </section>
      <section className="card">
        <h2 className="h2">老後にいくら必要？</h2>
        <p className="big">{yen(old.needed)}</p>
        <p className="sub">{Math.max(plan.self.retireAge, plan.startYear - 1 - plan.self.birthYear)}歳の年末に必要な貯蓄。年金で足りない分の合計で、その間の物価の上昇と運用益も見込んでいます。</p>
        <dl className="pairs">
          <div><dt>そのときの見込み</dt><dd>{yen(old.expected)}</dd></div>
          <div><dt>{old.gap >= 0 ? "余裕" : "不足"}</dt><dd style={old.gap < 0 ? { color: "var(--bad)" } : undefined}>{yen(Math.abs(old.gap))}</dd></div>
        </dl>
        {old.fixes && <div className="warnbox">
          <p className="font-bold">不足をなくすには、次のどれか1つ</p>
          <ul className="list-disc pl-5">
            {old.fixes.saveMonthly !== undefined && <li>退職まで、毎月の支出を{yenFine(old.fixes.saveMonthly)}減らして貯める</li>}
            {old.fixes.workYears !== undefined && <li>あと{old.fixes.workYears}年長く働く</li>}
            {old.fixes.cutMonthly !== undefined && <li>老後の生活費を毎月{yenFine(old.fixes.cutMonthly)}下げる</li>}
            {Object.values(old.fixes).every((v) => v === undefined) && <li>1つだけでは足りません。いくつかを組み合わせて見直してください</li>}
          </ul>
        </div>}
      </section>
    </div>
  );
}

function Big({ result }: { result: Result }) {
  const list = bigExpenses(result);
  if (list.length === 0) return null;
  return (
    <section className="card">
      <h2 className="h2">大きな支出の予定</h2>
      <dl className="pairs">{list.slice(0, 12).map((e, i) => <div key={i}><dt className="num">{e.year}年（{e.age}歳） {e.label}</dt><dd>{yen(e.amount)}</dd></div>)}</dl>
      {list.length > 12 && <details><summary className="link">残りの{list.length - 12}件を見る</summary><dl className="pairs">{list.slice(12).map((e, i) => <div key={i}><dt className="num">{e.year}年（{e.age}歳） {e.label}</dt><dd>{yen(e.amount)}</dd></div>)}</dl></details>}
      <p className="sub">1件50万円以上のもの。今の物価での額です。入学は、その年の1年分の費用です。</p>
    </section>
  );
}

function Notes({ a, built, result, toDetails }: { a: Answers; built: Built; result: Result; toDetails: () => void }) {
  const guessed = [...built.guessed, ...result.estimated.map((x) => `${x}（年収から推定）`)];
  if (guessed.length === 0) return null;
  return (
    <section className="card">
      <h2 className="h2">推定で計算しているところ</h2>
      <p>{guessed.join("、")}</p>
      {a.v.kosei === undefined && <p className="sub">ねんきん定期便の数字を入れると、年金の精度が上がります。</p>}
      <div><button type="button" className="btn quiet" onClick={toDetails}>詳しく答える</button></div>
    </section>
  );
}

function AnswerList({ a }: { a: Answers }) {
  const show = (id: string): string => {
    const q = QUESTIONS.find((x) => x.id === id)!;
    if (a.src[id] === "unknown") return "わからない";
    if (q.kind === "children") return a.children.length ? `${a.children.length}人` : "なし";
    if (q.kind === "events") return a.events.length ? a.events.map((e) => e.name).join("、") : "なし";
    const v = a.v[id];
    if (q.kind === "year") return `${v}年`;
    if (q.kind === "fields") return q.fields!.map((f) => (typeof a.v[f.id] === "number" ? `${Number(((a.v[f.id] as number) / f.scale).toPrecision(10)).toLocaleString("ja-JP")}${f.unit}` : f.empty === 0 ? "なし" : "目安")).join("・");
    const options = typeof q.options === "function" ? q.options(a) : q.options!;
    if (a.src[id] === "exact" && q.exact && typeof v === "number") return `${(v / q.exact.scale).toLocaleString("ja-JP")}${q.exact.unit}`;
    return options.find((o) => o.value === v)?.label ?? "";
  };
  return (
    <section className="card">
      <h2 className="h2">回答</h2>
      <dl className="pairs answers">
        {visibleQuestions(a).map((q, i) => (
          <div key={q.id}>
            <dt>{q.title.replace(/？$/, "").replace(/は$/, "")}{a.memo[q.id] && <span className="sub block whitespace-pre-wrap">メモ：{a.memo[q.id]}</span>}</dt>
            <dd className="flex items-baseline gap-3">{show(q.id)}<button type="button" className="link shrink-0" aria-label={`「${q.title}」の回答を直す`} onClick={() => setAnswers((x) => ({ ...x, done: false, step: i }))}>直す</button></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
