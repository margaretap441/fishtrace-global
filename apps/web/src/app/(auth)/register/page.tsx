"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field } from "@/components/ui";

export default function Register() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr("");
    const d = Object.fromEntries(new FormData(e.currentTarget));
    const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const r = await post("/api/auth/register", d);
    if (!r.ok) { setBusy(false); return setErr((await r.json()).error?.message ?? "Registrasi gagal"); }
    const l = await post("/api/auth/login", { email: d.email, password: d.password });
    setBusy(false);
    if (!l.ok) return router.push("/login");
    router.push((await l.json()).data.redirectTo); router.refresh();
  }
  return (
    <main className="grid min-h-screen place-items-center bg-sand p-4">
      <div className="w-full max-w-md"><Card title="Daftar akun FishTrace">
        <form onSubmit={submit} className="space-y-3">
          <fieldset className="flex gap-4 text-sm">
            <legend className="mb-1 font-medium">Saya adalah</legend>
            <label><input type="radio" name="role" value="EXPORTER" defaultChecked /> Nelayan / eksportir</label>
            <label><input type="radio" name="role" value="IMPORTER" /> Importir</label>
          </fieldset>
          <Field label="Nama lengkap" id="fullName" name="fullName" required />
          <Field label="Nama usaha / perusahaan" id="companyName" name="companyName" required />
          <Field label="Kode negara (2 huruf)" id="countryCode" name="countryCode" maxLength={2} defaultValue="ID" required />
          <Field label="Email" id="email" name="email" type="email" autoComplete="email" required />
          <Field label="Password (min. 10 karakter)" id="password" name="password" type="password" minLength={10} autoComplete="new-password" required />
          {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Memproses..." : "Daftar"}</Button>
        </form>
        <p className="mt-4 text-sm">Sudah punya akun? <Link href="/login" className="font-medium text-ocean-600 underline">Masuk</Link></p>
      </Card></div>
    </main>
  );
}
