"use client";
import { useState } from "react";
import { Button, Card, yen } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";

export default function Offers() {
  const { data, error, reload } = useData<{ items: any[] }>("/api/offers");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function respond(id: string, body: object) {
    try {
      const r = await post(`/api/offers/${id}/respond`, body);
      setMsg(r.order_id ? "Penawaran diterima, order dibuat. Lihat di menu Pesanan." : "Respons terkirim."); setErr(""); reload();
    } catch (e) { setErr((e as Error).message); }
  }
  function counter(o: any) {
    const p = window.prompt("Harga baru (¥/kg):", String(o.price_per_kg));
    if (p) respond(o.id, { action: "COUNTER", pricePerKg: Number(p) });
  }

  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Penawaran</h1>
      <Notice error={error || err} ok={msg} />
      <div className="space-y-3">
        {data?.items.length === 0 && <p className="text-sm text-ocean-600">Belum ada penawaran. Buat dari menu Marketplace.</p>}
        {data?.items.map((o) => (
          <Card key={o.id}>
            <div className="flex items-center justify-between">
              <p className="font-medium">{o.quantity_kg} kg × {yen(o.price_per_kg)}/kg</p><Status s={o.status} />
            </div>
            <p className="text-xs text-ocean-600">Diajukan oleh {o.proposed_by === "IMPORTER" ? "Anda" : "eksportir"} · tujuan {o.destination_country}{o.destination_port ? `, ${o.destination_port}` : ""}</p>
            {o.status === "PENDING" && o.proposed_by === "EXPORTER" && (
              <div className="mt-3 flex gap-2">
                <Button onClick={() => respond(o.id, { action: "ACCEPT" })}>Terima</Button>
                <Button className="bg-ocean-900" onClick={() => counter(o)}>Tawar balik</Button>
                <Button className="bg-red-700 hover:bg-red-800" onClick={() => respond(o.id, { action: "REJECT" })}>Tolak</Button>
              </div>
            )}
            {o.status === "PENDING" && o.proposed_by === "IMPORTER" && <p className="mt-2 text-sm text-ocean-600">Menunggu respons eksportir.</p>}
          </Card>
        ))}
      </div>
    </>
  );
}
