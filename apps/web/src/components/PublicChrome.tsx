import Link from "next/link";
import type { ReactNode } from "react";

export function PublicPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <Link href="/" className="text-lg font-bold">Fish<span className="text-teal-accent">Trace</span> Global</Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/about" className="hover:underline">Tentang</Link><Link href="/how-it-works" className="hover:underline">Cara kerja</Link>
          <Link href="/marketplace-preview" className="hover:underline">Marketplace</Link><Link href="/login" className="hover:underline">Masuk</Link>
          <Link href="/register" className="rounded-lg bg-ocean-600 px-4 py-2 font-semibold text-white hover:bg-ocean-700">Daftar</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10"><h1 className="mb-6 text-3xl font-bold">{title}</h1>{children}</main>
      <footer className="border-t border-ocean-100 px-6 py-6 text-center text-xs text-ocean-700">Verifikasi FishTrace adalah verifikasi platform, bukan sertifikasi pemerintah.</footer>
    </>
  );
}
