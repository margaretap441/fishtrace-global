"use client";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { post, useData } from "@/lib/client";

const TABS = [["batch", "Batch"], ["exporter", "Eksportir"], ["vessel", "Kapal"], ["document", "Dokumen"], ["storage", "Storage"]] as const;

export default function Verification() {
  const [tab, setTab] = useState<string>("batch");
  const { data, error, reload } = useData<{ id: string; title: string; subtitle: string }[]>(`/api/admin/queue?entity=${tab}`);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function decide(id: string, decision: string) {
    let reason: string | undefined;
    if (decision !== "VERIFIED") { reason = window.prompt("Alasan (wajib):")?.trim(); if (!reason) return; }
    const notes = decision === "VERIFIED" ? window.prompt("Catatan verifikasi (opsional):")?.trim() || undefined : undefined;
    try { await post("/api/admin/decisions", { entity: tab, id, decision, reason, notes }); setMsg("Keputusan tersimpan."); setErr(""); reload(); }
    catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Antrean verifikasi</h1>
      <p className="mb-4 text-xs text-ocean-600">Verifikasi platform, bukan sertifikasi resmi pemerintah. Setiap keputusan tercatat permanen.</p>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setMsg(""); }}
            className={`rounded-lg px-3 py-1.5 text-sm ${tab === k ? "bg-ocean-600 text-white" : "bg-white text-ocean-700 border border-ocean-100"}`}>{l}</button>
        ))}
      </div>
      <Notice error={error || err} ok={msg} />
      <div className="space-y-3">
        {data?.length === 0 && <p className="text-sm text-ocean-600">Tidak ada yang menunggu verifikasi.</p>}
        {data?.map((i) => (
          <Card key={i.id}>
            <p className="font-medium">{i.title}</p><p className="text-sm text-ocean-600">{i.subtitle}</p>
            <div className="mt-3 flex gap-2">
              <Button onClick={() => decide(i.id, "VERIFIED")}>Setujui</Button>
              <Button className="bg-amber-600 hover:bg-amber-700" onClick={() => decide(i.id, "REVISION_REQUIRED")}>Minta revisi</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={() => decide(i.id, "REJECTED")}>Tolak</Button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
