"use client";
import { useState } from "react";
import { DETAILS, PATHS, parseSaved, type Answers, type Built, type ChildAnswer, type Field } from "../lib/answers.ts";
import { SOURCES, type HouseKind } from "../lib/rates.ts";
import { SCENARIOS } from "../lib/scenarios.ts";
import { takeHome } from "../lib/takehome.ts";
import { TARGETS } from "../lib/goals.ts";
import type { Scenario, ScenarioName } from "../lib/types.ts";
import { SCENARIO_LABEL, yenFine } from "./format.ts";
import { NumberField } from "./inputs.tsx";
import { clearAnswers, setAnswers, setValue, useDeleteFailed } from "./store.ts";

const HOUSE: [HouseKind, string][] = [["new-long", "新築：長期優良・低炭素住宅"], ["new-zeh", "新築：ZEH水準"], ["new-eco", "新築：省エネ基準適合"], ["used-high", "中古：長期優良・ZEH水準など"], ["used-eco", "中古：省エネ基準適合"], ["used-other", "中古：そのほか"], ["none", "控除なし"]];

export function Details({ a, built }: { a: Answers; built: Built }) {
  const updateChild = (i: number, c: Partial<ChildAnswer>) => setAnswers((x) => ({ ...x, children: x.children.map((k, n) => (n === i ? { ...k, ...c } : k)) }));
  return (
    <>
      <p className="sub">わかるところだけで大丈夫です。入れるとすぐに結果へ反映されます。</p>
      <PayCheck a={a} built={built} />
      {DETAILS.filter((d) => !d.when || d.when(a)).map((d) => (
        <section className="card" key={d.title}>
          <h2 className="h2">{d.title}</h2>
          <div className="fields">{d.fields.filter((f) => !f.when || f.when(a)).map((f) => <NumberField key={f.id} field={f} value={a.v[f.id]} onValue={(v) => setValue(f.id, v)} />)}</div>
          {d.title === "仕事" && a.v.work === "director" && <label className="check"><input type="checkbox" checked={a.v.employmentInsurance === true} onChange={(e) => setValue("employmentInsurance", e.target.checked)} />雇用保険に入っている（部長などを兼ねる役員）</label>}
          {d.title === "住まいと借入" && built.home && <label className="field"><span>買う家の種類（住宅ローン控除の額が変わります）</span><select value={String(a.v.houseKind ?? "new-zeh")} onChange={(e) => setValue("houseKind", e.target.value)}>{HOUSE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        </section>
      ))}
      {a.children.length > 0 && (
        <section className="card">
          <h2 className="h2">子どもごとの進路</h2>
          {a.children.map((c, i) => (
            <div className="flex flex-col gap-2" key={i}>
              <label className="field"><span>第{i + 1}子（{c.birthYear}年生まれ）</span>
                <select value={c.path ?? ""} onChange={(e) => updateChild(i, { path: e.target.value || undefined })}><option value="">全員に共通の進路</option>{Object.entries(PATHS).map(([v, p]) => <option key={v} value={v}>{p.label}</option>)}</select>
              </label>
              <label className="check"><input type="checkbox" checked={c.away ?? false} onChange={(e) => updateChild(i, { away: e.target.checked })} />大学などでは下宿する</label>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

/** 源泉徴収票・給与明細との答え合わせ */
function PayCheck({ a, built }: { a: Answers; built: Built }) {
  const { plan } = built;
  if (plan.self.work === "none") return null;
  const year = new Date().getFullYear();
  const ages = plan.children.map((c) => year - c.birthYear);
  const spouseHere = plan.spouse && plan.marriageYear === undefined && plan.spouse.work !== "other";
  const sp = spouseHere ? { income: Math.max(0, plan.spouse!.gross - 740_000), age: year - plan.spouse!.birthYear } : undefined;
  const mine = !spouseHere || plan.self.gross >= plan.spouse!.gross; // 子の扶養は年収の多い方
  const t = takeHome(plan.self, year, {
    spouse: sp && mine ? sp : undefined,
    dependentsYoung: mine ? ages.filter((n) => n >= 0 && n < 16).length : 0,
    dependentsGeneral: mine ? ages.filter((n) => n >= 16 && n <= 18).length : 0,
    dependentsSpecific: mine ? ages.filter((n) => n >= 19 && n <= 22).length : 0,
  });
  const actual = typeof a.v.actualNet === "number" ? a.v.actualNet : undefined;
  const diff = actual ? (t.net - actual) / actual : undefined;
  const f: Field = { id: "actualNet", label: "実際の手取り（年）", unit: "万円", scale: 10_000, min: 10, max: 100_000, optional: true, help: "源泉徴収票の「支払金額」から、社会保険料・源泉徴収税額・住民税（年額）を引いた額" };
  return (
    <section className="card">
      <h2 className="h2">手取りの答え合わせ</h2>
      <dl className="pairs">
        <div><dt>額面の年収</dt><dd>{yenFine(t.gross)}</dd></div>
        <div><dt>社会保険料</dt><dd>{yenFine(t.social)}</dd></div>
        <div><dt>所得税</dt><dd>{yenFine(t.incomeTax)}</dd></div>
        <div><dt>住民税</dt><dd>{yenFine(t.residentTax)}</dd></div>
        <div><dt>計算した手取り</dt><dd>{yenFine(t.net)}</dd></div>
      </dl>
      <NumberField field={f} value={a.v.actualNet} onValue={(v) => setValue("actualNet", v)} />
      {diff !== undefined && <p className={Math.abs(diff) <= 0.03 ? "okbox" : "warnbox"}>計算は実際より{(Math.abs(diff) * 100).toFixed(1)}%{diff >= 0 ? "多め" : "少なめ"}です。{Math.abs(diff) <= 0.03 ? "目標の3%以内に入っています。" : "正確な年収・賞与・健康保険の料率を入れると近づきます。住宅ローン控除やふるさと納税、iDeCoがある年は、ずれが出ます。"}</p>}
    </section>
  );
}

const RATE_ROWS: { key: keyof Omit<Scenario, "name">; label: string }[] = [
  { key: "inflation", label: "物価の上昇" }, { key: "investReturn", label: "投資の利回り" }, { key: "cashReturn", label: "預貯金の金利" },
  { key: "wageGap", label: "給料の伸び（物価との差）" }, { key: "pensionGap", label: "年金の伸び（物価との差）" }, { key: "loanRateRise", label: "ローン金利の上昇（6年目から）" },
];
const NAMES: ScenarioName[] = ["good", "base", "bad"];

function RateInput({ label, value, onValue, min = -10, max = 30 }: { label: string; value: number; onValue: (v: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState(() => String(Number((value * 100).toPrecision(8))));
  const n = Number(text.normalize("NFKC").replace("−", "-"));
  const ok = text.trim() !== "" && Number.isFinite(n) && n >= min && n <= max;
  return <input aria-label={label} aria-invalid={!ok} style={ok ? undefined : { borderColor: "var(--bad)" }} inputMode="decimal" className="text-right" value={text} onChange={(e) => {
    setText(e.target.value);
    const v = Number(e.target.value.normalize("NFKC").replace("−", "-"));
    if (e.target.value.trim() !== "" && Number.isFinite(v) && v >= min && v <= max) onValue(Number((v / 100).toPrecision(10)));
  }} />;
}

const STATUS = { confirmed: "公的資料で確認", secondary: "二次資料で確認", assumed: "仮の数字" } as const;

export function Premises({ built }: { built: Built }) {
  const [version, setVersion] = useState(0);
  const setRate = (n: ScenarioName, key: keyof Omit<Scenario, "name">, v: number) => setAnswers((x) => ({ ...x, assume: { ...x.assume, scenarios: { ...x.assume.scenarios, [n]: { ...x.assume.scenarios?.[n], [key]: v } } } }));
  return (
    <>
      <section className="card" key={version}>
        <h2 className="h2">3本の見通しの前提（年率・%）</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="text-left font-normal" scope="col"><span className="sr-only">項目</span></th>{NAMES.map((n) => <th key={n} scope="col" className="px-1 pb-1">{SCENARIO_LABEL[n]}</th>)}</tr></thead>
            <tbody>{RATE_ROWS.map((r) => <tr key={r.key}><th scope="row" className="min-w-28 py-1 pr-2 text-left font-normal">{r.label}</th>{NAMES.map((n) => <td key={n} className="min-w-18 px-1 py-1"><RateInput label={`${r.label}（${SCENARIO_LABEL[n]}）`} value={built.scenarios[n][r.key]} onValue={(v) => setRate(n, r.key, v)} /></td>)}</tr>)}</tbody>
          </table>
        </div>
        <h2 className="h2">家の予算の基準（手取りに占める住居費・%）</h2>
        <div className="grid grid-cols-2 gap-4">
          <label className="field"><span>無理のない額</span><RateInput label="無理のない額の割合" min={5} max={60} value={built.ratios.comfortable} onValue={(v) => setAnswers((x) => ({ ...x, assume: { ...x.assume, comfortableRatio: v } }))} /></label>
          <label className="field"><span>上限額</span><RateInput label="上限額の割合" min={5} max={60} value={built.ratios.limit} onValue={(v) => setAnswers((x) => ({ ...x, assume: { ...x.assume, limitRatio: v } }))} /></label>
        </div>
        <p className="sub">初めの値はAIFPが置いた目安です（物価は標準で{SCENARIOS.base.inflation * 100}%、住居費は{TARGETS.comfortable.housingRatio * 100}%と{TARGETS.limit.housingRatio * 100}%）。</p>
        <div><button type="button" className="btn quiet" onClick={() => { setAnswers((x) => ({ ...x, assume: {} })); setVersion((v) => v + 1); }}>初めの値に戻す</button></div>
      </section>
      <section className="card">
        <h2 className="h2">使っている数字と出典</h2>
        <p className="sub">2026年度（令和8年度）の制度です。</p>
        <ul className="pairs">{Object.entries(SOURCES).map(([k, s]) => (
          <li key={k} className="border-t py-2" style={{ borderColor: "var(--line)" }}>
            <div className="row"><span>{s.url ? <a className="link" href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : s.label}</span><span className="sub">{STATUS[s.status]}</span></div>
            {s.note && <p className="sub">{s.note}</p>}
          </li>
        ))}</ul>
      </section>
      <section className="card">
        <h2 className="h2">簡略化していること</h2>
        <ul className="list-disc pl-5 text-sm">
          <li>健康保険は協会けんぽ東京の料率です。退職後の医療・介護保険料は、自治体によって大きく変わります。</li>
          <li>税金の区分は、物価と一緒に動くとみなしています。</li>
          <li>会社員は、55歳まで物価より年1%多く昇給し、61歳からは収入が7割になるとみなしています。会社役員は変わらないとみなします。</li>
          <li>投資の利益には税金をかけていません（NISAを想定）。</li>
          <li>iDeCo、生命保険料控除、ふるさと納税、加給年金、相続税は入っていません。</li>
          <li>大学の費用は学費と下宿の増加分だけで、受験費用や自宅生の通学費は含みません。</li>
        </ul>
        <p className="sub">金融商品のすすめや、個別の税務相談を行うものではありません。大きな決断の前には、専門家に確認してください。</p>
      </section>
    </>
  );
}

export function DataPanel({ a }: { a: Answers }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [confirming, setConfirming] = useState(false);
  const [cleared, setCleared] = useState(false);
  const deleteFailed = useDeleteFailed();
  const save = () => {
    const d = new Date();
    const url = URL.createObjectURL(new Blob([JSON.stringify(a, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `AIFP-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.aifp.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <section className="card">
        <h2 className="h2">書き出しと読み込み</h2>
        <p className="sub">回答はこの端末の、このブラウザの中だけにあります。別の端末で使うときや、控えを残すときに書き出してください。ファイルには年収などがそのまま入ります。</p>
        <div><button type="button" className="btn" onClick={save}>回答をファイルに書き出す</button></div>
        <label className="field"><span>書き出したファイルを読み込む（今の回答は置き換わります）</span>
          <input type="file" accept=".json,application/json" onChange={async (e) => {
            const input = e.target;
            const file = input.files?.[0];
            if (!file) return;
            try {
              if (file.size > 1_000_000) throw new Error("ファイルが大きすぎます");
              setAnswers(parseSaved(await file.text()));
              setMessage({ ok: true, text: "読み込みました。" });
            } catch (err) {
              setMessage({ ok: false, text: err instanceof Error ? err.message : "読み込めませんでした" });
            }
            input.value = "";
          }} />
        </label>
        {message && <p role="status" className={message.ok ? "okbox" : "error"}>{message.text}</p>}
      </section>
      <section className="card">
        <h2 className="h2">回答をすべて消す</h2>
        {confirming ? <div className="flex flex-wrap gap-2"><button type="button" className="btn danger" onClick={() => { const ok = clearAnswers(); setCleared(ok); if (ok) setConfirming(false); }}>消す（元に戻せません）</button><button type="button" className="btn quiet" onClick={() => setConfirming(false)}>やめる</button></div>
          : <div><button type="button" className="btn danger" onClick={() => { setCleared(false); setConfirming(true); }}>すべて消す</button></div>}
        {deleteFailed && <p role="alert" className="error">この端末の保存を消せませんでした。回答はまだ残っている可能性があります。ブラウザの設定（プライベートブラウズやサイトデータの制限）を確認して、もう一度お試しください。</p>}
        {cleared && !deleteFailed && <p role="status" className="okbox">この端末の回答を消しました。</p>}
      </section>
    </>
  );
}
