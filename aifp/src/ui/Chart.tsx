"use client";
import { useEffect, useRef, useState } from "react";
import type { Year } from "../lib/simulate.ts";
import type { ScenarioName } from "../lib/types.ts";
import { SCENARIO_LABEL, yen } from "./format.ts";

const ORDER: ScenarioName[] = ["good", "base", "bad"];
const color = (s: ScenarioName) => `var(--s-${s})`;

function ticks(min: number, max: number): number[] {
  const raw = (max - min) / 5 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.999; v += step) out.push(v);
  return out;
}
const axis = (v: number) => (v === 0 ? "0" : Math.abs(v) >= 1e8 ? `${(v / 1e8).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}億` : `${Math.round(v / 1e4).toLocaleString("ja-JP")}万`).replace("-", "−");

/** 貯蓄残高の推移。3本の見通しを1つの軸で見せる */
export function AssetChart({ data, real }: { data: Record<ScenarioName, Year[]>; real: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(680);
  const [at, setAt] = useState<number>();
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const years = data.base;
  const val = (y: Year) => (real ? y.assets / y.inflation : y.assets);
  const all = ORDER.flatMap((s) => data[s].map(val));
  const t = ticks(Math.min(0, ...all), Math.max(0, ...all));
  const H = 340;
  const m = { l: 58, r: 48, t: 12, b: 44 };
  const x = (i: number) => m.l + (i / Math.max(1, years.length - 1)) * (w - m.l - m.r);
  const y = (v: number) => m.t + ((t.at(-1)! - v) / (t.at(-1)! - t[0])) * (H - m.t - m.b);
  const path = (s: ScenarioName) => data[s].map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(val(r)).toFixed(1)}`).join("");
  // 端の名前が重ならないように離す
  const ends = ORDER.map((s) => ({ s, y: y(val(data[s].at(-1)!)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
  const over = Math.max(0, ends.at(-1)!.y - (H - m.b));
  ends.forEach((e) => (e.y -= over));

  const move = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setAt(Math.min(years.length - 1, Math.max(0, Math.round(((clientX - r.left - m.l) / (w - m.l - m.r)) * (years.length - 1)))));
  };
  const cur = at === undefined ? undefined : years[at];
  const every = w < 480 ? 20 : 10;
  return (
    <div className="flex flex-col gap-2">
      <div className="legend">{ORDER.map((s) => <span key={s}><i style={{ background: color(s) }} />{SCENARIO_LABEL[s]}</span>)}</div>
      <div
        ref={box} className="chart" tabIndex={0} role="img" aria-label="貯蓄残高の推移のグラフ。左右の矢印キーで年を選べます。同じ数字は「表」でも見られます。"
        onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(undefined)} onBlur={() => setAt(undefined)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setAt((v) => Math.min(years.length - 1, Math.max(0, (v ?? 0) + (v === undefined ? 0 : e.key === "ArrowRight" ? 1 : -1))));
        }}
      >
        <svg height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
          {t.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--sub)" : "var(--line)"} />
              <text x={m.l - 6} y={y(v) + 4} textAnchor="end">{axis(v)}</text>
            </g>
          ))}
          {years.map((r, i) => r.selfAge % every === 0 && (
            <g key={r.year}>
              <text x={x(i)} y={H - 24} textAnchor="middle">{r.selfAge}歳</text>
              <text x={x(i)} y={H - 8} textAnchor="middle">{r.year}</text>
            </g>
          ))}
          {ORDER.map((s) => <path key={s} d={path(s)} fill="none" stroke={color(s)} strokeWidth={2} strokeLinejoin="round" />)}
          {ends.map((e) => <text key={e.s} x={w - m.r + 6} y={e.y + 4}>{SCENARIO_LABEL[e.s]}</text>)}
          {at !== undefined && (
            <g>
              <line x1={x(at)} x2={x(at)} y1={m.t} y2={H - m.b} stroke="var(--sub)" />
              {ORDER.map((s) => <circle key={s} cx={x(at)} cy={y(val(data[s][at]))} r={4} fill={color(s)} stroke="var(--card)" strokeWidth={2} />)}
            </g>
          )}
        </svg>
        {cur && at !== undefined && (
          <div className="tip" style={x(at) > w / 2 ? { left: Math.max(0, x(at) - 220) } : { left: Math.min(w - 208, x(at) + 12) }}>
            <div className="sub num">{cur.year}年・{cur.selfAge}歳</div>
            {ORDER.map((s) => <div key={s} className="row"><span className="sub"><i className="mr-1.5 inline-block h-0.5 w-4 align-middle" style={{ background: color(s) }} />{SCENARIO_LABEL[s]}</span><strong className="num">{yen(val(data[s][at]))}</strong></div>)}
            {cur.events.length > 0 && <div className="mt-1 text-xs">{cur.events.map((e) => e.label).join("、")}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
