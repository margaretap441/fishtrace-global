"use client";
import { useState } from "react";
import { Button, Card, Field } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";

export default function Vessels() {
  const { data, error, reload } = useData<any[]>("/api/vessels");
  const [err, setErr] = useState("");
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const d = Object.fromEntries(new FormData(form));
    try { await post("/api/vessels", { name: d.name, registrationNumber: d.reg, vesselType: d.type || undefined, fishingGear: d.gear || undefined, capacityGt: d.cap || undefined }); form.reset(); setErr(""); reload(); }
    catch (x) { setErr((x as Error).message); }
  }
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Kapal</h1>
      <Card title="Daftarkan kapal">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-3">
          <Field label="Nama kapal" id="n" name="name" required /><Field label="Nomor registrasi" id="r" name="reg" required />
          <Field label="Jenis kapal" id="t" name="type" /><Field label="Alat tangkap" id="g" name="gear" />
          <Field label="Kapasitas (GT)" id="c" name="cap" type="number" step="any" min={0} />
          <div className="flex items-end"><Button type="submit">Simpan</Button></div>
        </form>
        <Notice error={error || err} />
      </Card>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {data?.map((v) => (<Card key={v.id}><div className="flex justify-between"><p className="font-medium">{v.name}</p><Status s={v.verification_status} /></div>
          <p className="text-xs text-ocean-600">{v.code} · Reg {v.registration_number}</p></Card>))}
        {data?.length === 0 && <p className="text-sm text-ocean-600">Belum ada kapal.</p>}
      </div>
    </>
  );
}
