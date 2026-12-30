"use client";

import { RecordForm } from "../record/record-form";

export function DemoRecord() {
  return (
    <RecordForm
      initialSlot="dinner"
      initialDate="2026-12-24"
      estimate={async () => ({
        ok: true,
        estimate: { comment: "見本の返事です。", note: "", items: [{ name: "ごはん", amount: "茶碗1杯", kcal: 234, p: 3.8, f: 0.5, c: 55.7 }] },
      })}
      save={async () => ({ error: "見本なので保存しません。" })}
    />
  );
}
