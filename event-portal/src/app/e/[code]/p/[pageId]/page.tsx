import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findEvent, getEvent } from "@/lib/viewer";
import { Blocks } from "@/ui/blocks";

type Props = { params: Promise<{ code: string; pageId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code, pageId } = await params;
  return { title: (await findEvent(code))?.pages.find((p) => p.id === pageId && p.visible)?.title };
}

export default async function CustomPage({ params }: Props) {
  const { code, pageId } = await params;
  const event = await getEvent(code);
  const page = event.pages.find((p) => p.id === pageId && p.kind === "custom" && p.visible) ?? notFound();
  return (
    <article className="stack">
      <h1 className="section-title">{page.title}</h1>
      <div className="card custom">
        {page.blocks.length > 0 ? <Blocks code={event.code} blocks={page.blocks} /> : <p className="hint">内容は準備中です。</p>}
      </div>
    </article>
  );
}
