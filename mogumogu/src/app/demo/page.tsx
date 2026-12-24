import { notFound } from "next/navigation";
import { jstToday, type Meal } from "@/lib/model";
import { Today } from "../ui/today";
import { DemoRecord } from "./demo-record";

// 画面の確認用。開発中だけ開ける。何も保存しない
const meals: Meal[] = [
  {
    id: "1", slot: "lunch", memo: "", ai_comment: "汁ものがあっていいですね。夜は野菜を一皿足すとさらに◎。", ai_note: "塩分はやや多め",
    items: [
      { name: "鮭おにぎり", amount: "2個", kcal: 370, p: 10, f: 3, c: 76 },
      { name: "豚汁", amount: "1杯", kcal: 180, p: 9, f: 9, c: 14 },
    ],
  },
];

export default function DemoPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="page">
      <h1 className="title">もぐもぐ（見本）</h1>
      <Today date={jstToday()} targets={{ target_kcal: 2000, ratio_p: 15, ratio_f: 25, ratio_c: 60 }} meals={meals} />
      <DemoRecord />
    </main>
  );
}
