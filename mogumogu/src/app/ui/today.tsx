import Link from "next/link";
import { SLOT_LABEL, SLOTS, sumItems, targetGrams, type Meal, type Targets } from "@/lib/model";

export function Today({
  date,
  targets,
  meals,
  onDelete,
}: {
  date: string;
  targets: Targets;
  meals: Meal[];
  onDelete?: (formData: FormData) => Promise<void>;
}) {
  const total = sumItems(meals.flatMap((m) => m.items));
  const goal = targetGrams(targets);
  const rest = targets.target_kcal - total.kcal;
  const note = meals.findLast((m) => m.ai_note)?.ai_note;
  const [, month, day] = date.split("-").map(Number);
  return (
    <>
      <section className="card">
        <h2>{month}月{day}日</h2>
        <p className="big">
          {rest >= 0 ? "あと " : "目標より +"}
          <strong>{Math.abs(rest).toLocaleString()}</strong> kcal
        </p>
        <p className="sub">
          {total.kcal.toLocaleString()} / {targets.target_kcal.toLocaleString()} kcal
        </p>
        <Bar label="たんぱく質" value={total.p} goal={goal.p} />
        <Bar label="脂質" value={total.f} goal={goal.f} />
        <Bar label="炭水化物" value={total.c} goal={goal.c} />
        {note && <p className="note">{note}</p>}
      </section>
      {SLOTS.map((slot) => {
        const list = meals.filter((m) => m.slot === slot);
        return (
          <section key={slot} className="card">
            <div className="row">
              <h2>{SLOT_LABEL[slot]}</h2>
              <span className="sub">{list.length ? `${sumItems(list.flatMap((m) => m.items)).kcal} kcal` : ""}</span>
              <Link className="add" href={`/record?slot=${slot}`} aria-label={`${SLOT_LABEL[slot]}を記録`}>＋ 記録</Link>
            </div>
            {list.map((meal) => (
              <div key={meal.id} className="meal">
                <ul>
                  {meal.items.map((i, n) => (
                    <li key={n} className="row">
                      <span>{i.name} <small>{i.amount}</small></span>
                      <span>{Math.round(i.kcal)}</span>
                    </li>
                  ))}
                </ul>
                {meal.ai_comment && <p className="comment">{meal.ai_comment}</p>}
                {onDelete && (
                  <details>
                    <summary>この記録を消す</summary>
                    <form action={onDelete}>
                      <input type="hidden" name="id" value={meal.id} />
                      <button className="link danger">消す（元に戻せません）</button>
                    </form>
                  </details>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

function Bar({ label, value, goal }: { label: string; value: number; goal: number }) {
  const pct = goal ? (value / goal) * 100 : 0;
  return (
    <div className="pfc">
      <div className="row">
        <span>{label}</span>
        <span className="sub">{value} / {goal} g{pct > 110 ? "（多め）" : ""}</span>
      </div>
      <div className="track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value}>
        <div className={pct > 110 ? "fill over" : "fill"} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}
