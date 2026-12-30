import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, getViewer } from "@/lib/data";
import { signOut } from "../actions";
import { saveProfile } from "./actions";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "設定" };

export default async function SettingsPage() {
  const { supabase, member } = await getViewer();
  if (!member) redirect("/");
  const profile = await getProfile(supabase);
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">{profile ? "設定" : "はじめに"}</h1>
        {profile && <Link className="link" href="/">もどる</Link>}
      </header>
      <ProfileForm profile={profile} save={saveProfile} />
      <form action={signOut}><button className="link">ログアウト</button></form>
    </main>
  );
}
