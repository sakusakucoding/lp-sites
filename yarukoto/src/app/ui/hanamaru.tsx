// 花丸スタンプ：まわりの花びら＋中のうずまき（試作版と同じ形）
function path() {
  const N = 9, R = 36;
  const pt = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
    return [50 + R * Math.cos(a), 50 + R * Math.sin(a)];
  };
  const [x0, y0] = pt(0);
  const ch = 2 * R * Math.sin(Math.PI / N);
  let d = `M${x0.toFixed(1)} ${y0.toFixed(1)}`;
  for (let i = 1; i <= N; i++) {
    const [x, y] = pt(i);
    d += ` A${(ch * 0.6).toFixed(1)} ${(ch * 0.6).toFixed(1)} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  let s = "";
  for (let t = 0; t <= (5.4 * Math.PI) / 2; t += 0.2) {
    const r = 24 - t * 2.2, a = -Math.PI / 2 + t;
    s += (s ? " L" : " M") + (50 + r * Math.cos(a)).toFixed(1) + " " + (50 + r * Math.sin(a)).toFixed(1);
  }
  return d + s;
}
const D = path();

export function Hanamaru({ className = "st" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <path d={D} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
