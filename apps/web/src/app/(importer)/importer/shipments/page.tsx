"use client";
import { useState } from "react";
import { Button, Card, Field } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";
import { ChainAction } from "@/components/ChainAction";

function Detail({ id, onDone }: { id: string; onDone: () => void }) {
  const { data: s, reload } = useData<any>(`/api/shipments/${id}`);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  if (!s) return <p className="mt-3 text-sm">Memuat...</p>;
  const canConfirm = ["ARRIVED", "CUSTOMS_INSPECTION"].includes(s.status);

  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await post(`/api/shipments/${id}/delivery`, { receivedWeightKg: d.weight, outcome: d.outcome, notes: d.notes || undefined });
      setMsg(d.outcome === "ACCEPTED" ? "Penerimaan dikonfirmasi." : "Dispute diajukan."); setErr(""); reload(); onDone();
    } catch (x) { setErr((x as Error).message); }
  }
  return (
    <div className="mt-3 border-t border-ocean-100 pt-3">
      <ol className="space-y-1 text-sm">
        {[...s.shipment_events].sort((a: any, b: any) => a.occurred_at.localeCompare(b.occurred_at)).map((e: any, i: number) => (
          <li key={i} className="flex gap-2"><span className="text-ocean-600">{new Date(e.occurred_at).toLocaleString("id-ID")}</span><Status s={e.status} />{e.note && <span>{e.note}</span>}</li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-ocean-600">Kontainer {s.container_number ?? "-"} · Seal {s.seal_number ?? "-"} · B/L {s.bill_of_lading_number ?? "-"} · ETA {s.estimated_arrival ?? "-"}</p>
      <Notice error={err} ok={msg} />
      {canConfirm && (
        <form onSubmit={confirm} className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Berat diterima (kg)" id={`w${id}`} name="weight" type="number" step="any" min={0} required />
          <label className="block text-sm font-medium">Hasil
            <select name="outcome" className="mt-1 block w-full rounded-lg border border-ocean-100 px-3 py-2 text-sm"><option value="ACCEPTED">Diterima sesuai</option><option value="DISPUTED">Ajukan dispute</option></select></label>
          <div className="sm:col-span-2"><Field label="Catatan (wajib jika dispute)" id={`n${id}`} name="notes" /></div>
          <Button type="submit" className="sm:col-span-2">Konfirmasi</Button>
        </form>
      )}
      {s.status === "DELIVERED" && <p className="mt-2 text-xs text-ocean-600">Status DELIVERED tidak otomatis menyelesaikan seluruh kewajiban pembayaran dan hukum.</p>}
      {s.status === "DELIVERED" && <div className="mt-3"><ChainAction entityType="shipment" entityId={id} instruction="confirm_delivery" label="Catat konfirmasi di Solana" compact onDone={reload} /></div>}
    </div>
  );
}

export default function Shipments() {
  const { data, error, reload } = useData<{ items: any[] }>("/api/shipments");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Pengiriman</h1>
      <Notice error={error} />
      <div className="space-y-3">
        {data?.items.length === 0 && <p className="text-sm text-ocean-600">Belum ada pengiriman.</p>}
        {data?.items.map((s) => (
          <Card key={s.id}>
            <div className="flex items-center justify-between">
              <div><p className="font-semibold">{s.code}</p><p className="text-xs text-ocean-600">{s.departure_port ?? "-"} → {s.destination_port ?? "-"}</p></div>
              <div className="flex items-center gap-3"><Status s={s.status} />
                <Button className="bg-ocean-900" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "Tutup" : "Lacak"}</Button></div>
            </div>
            {open === s.id && <Detail id={s.id} onDone={reload} />}
          </Card>
        ))}
      </div>
    </>
  );
}
