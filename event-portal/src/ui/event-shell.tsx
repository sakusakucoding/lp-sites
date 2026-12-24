"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

function TabLabel({ title }: { title: string }) {
  const { pending } = useLinkStatus();
  return <span data-pending={pending}>{title}</span>;
}

export function Tabs({ base, tabs, label }: { base: string; tabs: { path: string; title: string; off?: boolean }[]; label: string }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // 横にはみ出したタブを開いたとき、選んでいるタブが見える位置まで送る
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (el && nav.current) nav.current.scrollLeft = el.offsetLeft - (nav.current.clientWidth - el.offsetWidth) / 2;
  }, [path]);
  return (
    <nav className="tabs" aria-label={label} ref={nav}>
      {tabs.map((t) => {
        const href = t.path ? `${base}/${t.path}` : base;
        return (
          <Link key={t.path} href={href} aria-current={path === href ? "page" : undefined} data-off={t.off} prefetch={false}>
            <TabLabel title={t.title} />
          </Link>
        );
      })}
    </nav>
  );
}

/** 別のアプリから戻ってきたときなどに、開いたままの画面を最新にする */
export function Freshen() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const f = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 15_000) return;
      last = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", f);
    window.addEventListener("pageshow", f);
    return () => {
      document.removeEventListener("visibilitychange", f);
      window.removeEventListener("pageshow", f);
    };
  }, [router]);
  return null;
}
