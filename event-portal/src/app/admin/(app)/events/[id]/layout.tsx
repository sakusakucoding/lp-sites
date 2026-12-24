import type { Metadata } from "next";
import { adminEvent } from "@/lib/admin-data";
import { tabPath } from "@/lib/model";
import { AdminTabs, CopyUrl, Preview, PublishSwitch, type AdminTab } from "@/ui/admin/shell";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await adminEvent((await params).id)).title };
}

export default async function EventAdminLayout({ children, params }: Props & { children: React.ReactNode }) {
  const e = await adminEvent((await params).id);
  const base = `/admin/events/${e.id}`;
  // 参加者側のタブと同じ並びで編集できるようにする
  const tabs: AdminTab[] = [
    { path: "", title: "基本設定", view: null },
    ...e.pages.map((p) => ({ path: tabPath(p), title: p.title, view: tabPath(p), off: !p.visible })),
  ];
  return (
    <main className="ad-event">
      <div className="ad-event-head">
        <div>
          <h1 className="section-title">{e.title}</h1>
          <CopyUrl code={e.code} />
        </div>
        <PublishSwitch id={e.id} published={e.published} />
      </div>
      <AdminTabs base={base} tabs={tabs} />
      <div className="ad-split">
        <div className="ad-edit">{children}</div>
        <Preview base={base} code={e.code} tabs={tabs} />
      </div>
    </main>
  );
}
