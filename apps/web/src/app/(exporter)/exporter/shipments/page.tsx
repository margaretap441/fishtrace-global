"use client";
import { useState } from "react";
import { Button, Card, Select } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";
import { ChainAction } from "@/components/ChainAction";

// Mirrors shipment_transition_ok() in the database; the server remains the authority.
const NEXT: Record<string, string[]> = {
  PENDING: ["AWAITING_DOCUMENTS", "CANCELLED"], AWAITING_DOCUMENTS: ["EXPORT_READY", "CANCELLED"],
  EXPORT_READY: ["CUSTOMS_PROCESSING", "SHIPPED", "CANCELLED"], CUSTOMS_PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["IN_TRANSIT"], IN_TRANSIT: ["ARRIVED"], ARRIVED: ["CUSTOMS_INSPECTION"], CUSTOMS_INSPECTION: [],
};

export default function Shipments() {
  const { data, error, reload } = useData<{ items: any[] }>("/api/shipments");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function update(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget));
    try { await post(`/api/shipments/${id}/status`, { status: d.status, note: d.note || undefined }); setMsg("Status diperbarui."); setErr(""); reload(); }
    catch (x) { setErr((x as Error).message); setMsg(""); }
  }
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Pengiriman</h1>
      <p className="mb-4 text-xs text-ocean-600">Status DELIVERED ditetapkan importir lewat konfirmasi penerimaan.</p>
      <Notice error={error || err} ok={msg} />
      <div className="space-y-3">
        {data?.items.length === 0 && <p className="text-sm text-ocean-600">Belum ada shipment.</p>}
        {data?.items.map((s) => {
          const next = NEXT[s.status] ?? [];
          return (
            <Card key={s.id}>
              <div className="flex items-center justify-between"><div><p className="font-semibold">{s.code}</p><p className="text-xs text-ocean-600">Kontainer {s.container_number ?? "-"} · B/L {s.bill_of_lading_number ?? "-"}</p></div><Status s={s.status} /></div>
              {next.length > 0 && (
                <form onSubmit={(e) => update(e, s.id)} className="mt-3 flex flex-wrap items-end gap-2">
                  <Select label="Status berikutnya" id={`ns${s.id}`} name="status">{next.map((n) => <option key={n} value={n}>{n.replaceAll("_", " ")}</option>)}</Select>
                  <label className="text-sm font-medium">Catatan<input name="note" className="mt-1 block rounded-lg border border-ocean-100 px-3 py-2 text-sm" /></label>
                  <Button type="submit">Perbarui</Button>
                </form>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <ChainAction entityType="shipment" entityId={s.id} instruction="create_shipment_reference" label="Buat referensi on-chain" compact onDone={reload} />
                <ChainAction entityType="shipment" entityId={s.id} instruction="record_shipment_status" label="Sinkron status on-chain" compact onDone={reload} />
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
