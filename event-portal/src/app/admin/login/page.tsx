import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { LoginForm } from "@/ui/admin/login-form";

export const metadata: Metadata = { title: "管理者ログイン" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentAdmin()) redirect("/admin");
  return (
    <main className="login">
      <h1 className="section-title">管理者ログイン</h1>
      <div className="card"><LoginForm linkError={(await searchParams).error === "link"} /></div>
    </main>
  );
}
