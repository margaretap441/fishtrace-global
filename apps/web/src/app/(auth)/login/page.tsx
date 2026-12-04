"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr("");
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) });
    const j = await res.json(); setBusy(false);
    if (!res.ok) return setErr(j.error?.message ?? "Gagal masuk");
    router.push(j.data.redirectTo); router.refresh();
  }
  return (
    <main className="grid min-h-screen place-items-center bg-sand p-4">
      <div className="w-full max-w-sm"><Card title="Masuk ke FishTrace">
        <form onSubmit={submit} className="space-y-3">
          <Field label="Email" id="email" name="email" type="email" autoComplete="email" required />
          <Field label="Password" id="password" name="password" type="password" autoComplete="current-password" required />
          {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Memproses..." : "Masuk"}</Button>
        </form>
        <p className="mt-4 text-sm">Belum punya akun? <Link href="/register" className="font-medium text-ocean-600 underline">Daftar</Link></p>
      </Card></div>
    </main>
  );
}
