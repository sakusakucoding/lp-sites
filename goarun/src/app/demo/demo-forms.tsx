"use client";

import type { RunDraft } from "@/lib/model";
import { RunForm } from "../record/run-form";
import { Chat } from "../coach/[id]/chat";

export function DemoForms({ draft }: { draft: RunDraft }) {
  const nothing = async () => ({ error: "見本なので保存しません。" });
  return (
    <>
      <RunForm initial={draft} id={null} save={nothing} read={async () => ({ draft: { ...draft, distance_km: "10", duration: "1:00:00" } })} />
      <Chat
        threadId="demo"
        messages={[
          { id: "u", role: "user", content: "今週はあと何をするといい？" },
          { id: "c", role: "coach", content: "ロング走まで走れたので、次は休みにしましょう。\n日曜に気持ちよく30分ジョグできれば十分です。" },
        ]}
        send={nothing}
        add={nothing}
      />
    </>
  );
}
