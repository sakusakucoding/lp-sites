import Link from "next/link";
import {
  addDays, formatDuration, formatKm, formatPace, KIND_LABEL, monthGrid, totals, WEEKDAYS, weekday, weekStart, type Run,
} from "@/lib/model";

const short = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

export function RunList({ runs }: { runs: Run[] }) {
  if (!runs.length) return <p className="sub">まだ記録がありません。</p>;
  return (
    <ul>
      {runs.map((r) => (
        <li key={r.id} className="line">
          <Link href={`/runs/${r.id}`} className="block">
            <span className="row">
              <span>{short(r.ran_on)}（{WEEKDAYS[weekday(r.ran_on)]}） {KIND_LABEL[r.kind]}</span>
              <strong className="num">{formatKm(r.distance_km)} km</strong>
            </span>
            <span className="row sub">
              <span>{formatDuration(r.duration_sec)}・{formatPace(r.duration_sec, r.distance_km)}</span>
              <span>{r.avg_hr ? `♥ ${r.avg_hr}` : ""}</span>
            </span>
            {r.memo && <span className="sub block truncate">{r.memo}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function WeekSummary({ today, runs }: { today: string; runs: Run[] }) {
  const start = weekStart(today);
  const week = runs.filter((r) => r.ran_on >= start && r.ran_on <= addDays(start, 6));
  const t = totals(week);
  return (
    <section className="card stack">
      <h2>今週（{short(start)}〜{short(addDays(start, 6))}）</h2>
      <p className="big"><strong>{formatKm(t.km)}</strong> km・{t.count}回</p>
      <div className="week">
        {WEEKDAYS.map((label, i) => {
          const date = addDays(start, i);
          const km = totals(week.filter((r) => r.ran_on === date)).km;
          return (
            <div key={label} className={date === today ? "day today" : "day"}>
              <span>{label}</span>
              <span className={km ? "dot on" : "dot"}>{km ? formatKm(km) : ""}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** runs はこの月のカレンダーに出る週（前後の月の日も含む）ぶん */
export function Calendar({ month, today, runs }: { month: string; today: string; runs: Run[] }) {
  const inMonth = runs.filter((r) => r.ran_on.startsWith(month));
  const all = totals(inMonth);
  return (
    <section className="card stack">
      <p className="big"><strong>{formatKm(all.km)}</strong> km・{all.count}回</p>
      <table className="calendar">
        <thead>
          <tr>{WEEKDAYS.map((d) => <th key={d}>{d}</th>)}<th>週計</th></tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week) => {
            const monday = weekStart(week.find(Boolean)!);
            const sum = totals(runs.filter((r) => r.ran_on >= monday && r.ran_on <= addDays(monday, 6))).km;
            return (
              <tr key={monday}>
                {week.map((date, i) => {
                  const km = date ? totals(inMonth.filter((r) => r.ran_on === date)).km : 0;
                  return (
                    <td key={date ?? i} className={date === today ? "today" : undefined}>
                      {date && <><span className="sub">{Number(date.slice(8))}</span><b>{km ? formatKm(km) : ""}</b></>}
                    </td>
                  );
                })}
                <td className="sum">{sum ? formatKm(sum) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="sub">週計は月曜〜日曜の合計（前後の月の日も含む）。単位は km。</p>
    </section>
  );
}
