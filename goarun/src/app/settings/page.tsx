import { getProfile, requireMember } from "@/lib/data";
import { saveProfile, signOut } from "../actions";
import { Nav } from "../ui/nav";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "設定" };

export default async function SettingsPage() {
  const { supabase } = await requireMember();
  return (
    <main className="page">
      <h1 className="title">設定</h1>
      <ProfileForm profile={await getProfile(supabase)} save={saveProfile} />
      <form action={signOut}><button className="link">ログアウト</button></form>
      <Nav current="/settings" />
    </main>
  );
}
