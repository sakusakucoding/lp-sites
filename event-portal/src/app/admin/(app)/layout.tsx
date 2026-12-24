import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { logout } from "../login/actions";

export const metadata: Metadata = { title: { default: "管理画面", template: "%s｜管理画面" } };
export const dynamic = "force-dynamic";

// ここでの確認は表示のためのもの。各ページと操作も、それぞれの先頭で必ず確かめる
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const email = await requireAdmin();
  return (
    <>
      <header className="ad-head">
        <Link href="/admin">イベント管理</Link>
        <form action={logout}><span>{email}</span><button type="submit" className="btn-text">ログアウト</button></form>
      </header>
      {children}
    </>
  );
}
