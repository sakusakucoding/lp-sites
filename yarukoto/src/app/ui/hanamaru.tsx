import { useId } from "react";

// 花丸スタンプ：ロゴと同じ「花のバッジ＋黄色い丸＋チェック＋キラキラ」
function flower(N: number, R: number, bulge: number) {
  const pt = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
    return [50 + R * Math.cos(a), 50 + R * Math.sin(a)];
  };
  const [x0, y0] = pt(0);
  const r = (2 * R * Math.sin(Math.PI / N) * bulge).toFixed(1);
  let d = `M${x0.toFixed(1)} ${y0.toFixed(1)}`;
  for (let i = 1; i <= N; i++) {
    const [x, y] = pt(i);
    d += ` A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + "Z";
}
const PETALS = flower(10, 37, 0.62);
const star = (x: number, y: number, s: number) =>
  `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;

export function Hanamaru({ className = "st" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`p${id}`} cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#ffc49a" />
          <stop offset="1" stopColor="#ff8f7e" />
        </radialGradient>
        <linearGradient id={`c${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe68a" />
          <stop offset="1" stopColor="#ffb54d" />
        </linearGradient>
      </defs>
      <path d={PETALS} fill={`url(#p${id})`} stroke="#f2607a" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="50" cy="50" r="24" fill="#fff4e8" />
      <circle cx="50" cy="50" r="20.5" fill={`url(#c${id})`} />
      <path d="M39.5 50.5 L47 58 L61.5 42.5" fill="none" stroke="#f2607a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d={star(40.5, 39.5, 3.2)} fill="#fff" />
      <path d={star(60, 60.5, 3.8)} fill="#fff" />
    </svg>
  );
}
