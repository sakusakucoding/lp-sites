import Link from "next/link";

const TABS = [["/", "ホーム"], ["/runs", "一覧"], ["/coach", "コーチ"], ["/settings", "設定"]] as const;

export function Nav({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav className="nav">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === current ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
