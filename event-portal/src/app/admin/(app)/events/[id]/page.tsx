import { adminEvent } from "@/lib/admin-data";
import { AddPageForm, BasicsForm, TabsForm } from "@/ui/admin/basics";

export default async function BasicsPage({ params }: { params: Promise<{ id: string }> }) {
  const e = await adminEvent((await params).id);
  const tabs = e.pages.map(({ id, kind, title, visible }) => ({ id, kind, title, visible }));
  return (
    <div className="stack">
      <BasicsForm id={e.id} title={e.title} code={e.code} published={e.published} />
      <TabsForm id={e.id} tabs={tabs} />
      <AddPageForm id={e.id} />
    </div>
  );
}
