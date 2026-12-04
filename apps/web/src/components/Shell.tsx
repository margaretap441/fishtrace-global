import Link from "next/link";
import type { ReactNode } from "react";
import { ChatWidget } from "@/components/ChatWidget";
import { LogoutButton } from "./LogoutButton";

export type NavItem = { href: string; label: string };

/** Sidebar lists only pages that exist, so every link works. */
export function Shell({ title, email, role, nav, children }: { title: string; email: string; role: string; nav: NavItem[]; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-sand md:flex relative">
      <aside className="bg-ocean-900 p-4 md:w-60 md:shrink-0">
        <Link href="/" className="mb-6 block text-lg font-bold text-white">Fish<span className="text-teal-accent">Trace</span></Link>
        <p className="mb-2 px-3 text-xs uppercase tracking-wide text-white/50">{title}</p>
        <nav className="flex gap-1 md:flex-col">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm text-white/90 hover:bg-white/10">{n.label}</Link>
          ))}
          <LogoutButton />
        </nav>
      </aside>
      <div className="flex-1">
        <header className="border-b border-ocean-100 bg-white px-6 py-3 text-sm text-ocean-700">{email}</header>
        <main className="mx-auto max-w-5xl p-6">{children}</main>
      </div>
      <ChatWidget role={role} />
    </div>
  );
}
