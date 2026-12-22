"use client";
import type { Year } from "../lib/simulate.ts";
import { man } from "./format.ts";

type Row = { label: string; get: (y: Year) => number; kind?: "sum" };
const INCOME: Row[] = [
  { label: "給与", get: (y) => y.income.salary },
  { label: "年金", get: (y) => y.income.pension },
  { label: "児童手当", get: (y) => y.income.allowance },
  { label: "退職金", get: (y) => y.income.severance },
  { label: "臨時の収入", get: (y) => y.income.other },
  { label: "収入の合計", get: (y) => y.income.total, kind: "sum" },
];
const EXPENSE: Row[] = [
  { label: "税金", get: (y) => y.expense.tax },
  { label: "社会保険料", get: (y) => y.expense.social },
  { label: "生活費", get: (y) => y.expense.living },
  { label: "住居費", get: (y) => y.expense.housing },
  { label: "教育費", get: (y) => y.expense.education },
  { label: "大きな予定", get: (y) => y.expense.events },
  { label: "支出の合計", get: (y) => y.expense.total, kind: "sum" },
];
const BALANCE: Row[] = [
  { label: "年間の収支", get: (y) => y.net, kind: "sum" },
  { label: "運用益", get: (y) => y.returns },
  { label: "貯蓄残高", get: (y) => y.assets, kind: "sum" },
  { label: "ローン残高", get: (y) => y.loanBalance },
];

export function PlanTable({ years, real, childCount }: { years: Year[]; real: boolean; childCount: number }) {
  const cell = (r: Row, y: Year) => r.get(y) / (real ? y.inflation : 1);
  const rows = (list: Row[]) =>
    list.filter((r) => r.kind || years.some((y) => Math.abs(r.get(y)) >= 1)).map((r) => (
      <tr key={r.label} className={r.kind}>
        <th scope="row">{r.label}</th>
        {years.map((y) => {
          const v = cell(r, y);
          return <td key={y.year} className={v <= -5000 ? "minus" : undefined}>{man(v)}</td>;
        })}
      </tr>
    ));
  const head = (label: string) => <tr className="group"><th scope="rowgroup">{label}</th><td colSpan={years.length} /></tr>;
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="ライフプラン表（横に動かせます）">
      <table className="plan">
        <thead><tr><th scope="col">年</th>{years.map((y) => <th key={y.year} scope="col">{y.year}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">あなた</th>{years.map((y) => <td key={y.year}>{y.selfAge}歳</td>)}</tr>
          {years[0].spouseAge !== undefined && <tr><th scope="row">配偶者</th>{years.map((y) => <td key={y.year}>{y.spouseAge}歳</td>)}</tr>}
          {Array.from({ length: childCount }, (_, i) => <tr key={i}><th scope="row">第{i + 1}子</th>{years.map((y) => <td key={y.year}>{y.childAges[i] >= 0 ? `${y.childAges[i]}歳` : ""}</td>)}</tr>)}
          <tr><th scope="row">出来事</th>{years.map((y) => <td key={y.year} className="event">{y.events.map((e) => e.label).join("、")}</td>)}</tr>
          {head("収入（万円）")}{rows(INCOME)}
          {head("支出（万円）")}{rows(EXPENSE)}
          {head("残高（万円）")}{rows(BALANCE)}
        </tbody>
      </table>
    </div>
  );
}
