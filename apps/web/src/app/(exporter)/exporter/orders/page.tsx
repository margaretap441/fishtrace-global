"use client";
import { useState } from "react";
import { Button, Card, Field, yen } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";

export default function Incoming() {
  const offers = useData<{ items: any[] }>("/api/offers");
  const orders = useData<{ items: any[] }>("/api/orders");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [shipFor, setShipFor] = useState<string | null>(null);
  const reload = () => { offers.reload(); orders.reload(); };
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); setMsg(ok); setErr(""); reload(); } catch (e) { setErr((e as Error).message); setMsg(""); } };

  const counter = (o: any) => { const p = window.prompt("Harga balasan (¥/kg):", String(o.price_per_kg)); if (p) run(() => post(`/api/offers/${o.id}/respond`, { action: "COUNTER", pricePerKg: Number(p) }), "Tawaran balik terkirim."); };

  function ship(e: React.FormEvent<HTMLFormElement>, o: any) {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget));
    const items = o.order_items.map((i: any) => ({ orderItemId: i.id, quantityKg: Number(d[`q${i.id}`] || 0) })).filter((i: any) => i.quantityKg > 0);
    run(async () => { await post(`/api/orders/${o.id}/shipments`, { items, containerNumber: d.c || undefined, sealNumber: d.s || undefined, departurePort: d.dp || undefined, shippingCompany: d.sc || undefined, billOfLadingNumber: d.bl || undefined, estimatedArrival: d.eta || undefined }); setShipFor(null); }, "Shipment dibuat.");
  }

  const incoming = offers.data?.items.filter((o) => o.status === "PENDING" && o.proposed_by === "IMPORTER") ?? [];
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Pesanan masuk</h1>
      <Notice error={offers.error || orders.error || err} ok={msg} />
      <h2 className="mb-2 text-sm font-semibold text-ocean-700">Penawaran menunggu respons</h2>
      <div className="mb-6 space-y-3">
        {incoming.length === 0 && <p className="text-sm text-ocean-600">Tidak ada penawaran baru.</p>}
        {incoming.map((o) => (
          <Card key={o.id}><p className="font-medium">{o.quantity_kg} kg × {yen(o.price_per_kg)}/kg → {o.destination_country}</p>
            <div className="mt-3 flex gap-2">
              <Button onClick={() => run(() => post(`/api/offers/${o.id}/respond`, { action: "ACCEPT" }), "Diterima, order dibuat dan stok direservasi.")}>Terima</Button>
              <Button className="bg-ocean-900" onClick={() => counter(o)}>Tawar balik</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={() => run(() => post(`/api/offers/${o.id}/respond`, { action: "REJECT" }), "Ditolak.")}>Tolak</Button>
            </div></Card>
        ))}
      </div>
      <h2 className="mb-2 text-sm font-semibold text-ocean-700">Order</h2>
      <div className="space-y-3">
        {orders.data?.items.length === 0 && <p className="text-sm text-ocean-600">Belum ada order.</p>}
        {orders.data?.items.map((o) => {
          const pending = o.payments?.find((p: any) => p.status === "PENDING_CONFIRMATION");
          return (
            <Card key={o.id}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{o.code} · {yen(o.total_price)}</p><div className="flex gap-2"><Status s={o.order_status} /><Status s={o.payment_status} /></div></div>
              <div className="mt-3 flex flex-wrap gap-2">
                {pending && <><Button onClick={() => run(() => post(`/api/payments/${pending.id}/confirm`, { confirm: true }), "Pembayaran dikonfirmasi, stok tercatat terjual.")}>Konfirmasi pembayaran</Button>
                  <Button className="bg-red-700 hover:bg-red-800" onClick={() => run(() => post(`/api/payments/${pending.id}/confirm`, { confirm: false }), "Pembayaran ditolak.")}>Tolak pembayaran</Button></>}
                {["CONFIRMED", "IN_SHIPMENT"].includes(o.order_status) && <Button className="bg-ocean-900" onClick={() => setShipFor(shipFor === o.id ? null : o.id)}>Buat shipment</Button>}
              </div>
              {shipFor === o.id && (
                <form onSubmit={(e) => ship(e, o)} className="mt-3 grid gap-2 sm:grid-cols-3">
                  {o.order_items.map((i: any) => <Field key={i.id} label={`Kg dikirim (dipesan ${i.quantity_kg})`} id={`q${i.id}`} name={`q${i.id}`} type="number" step="any" min={0} defaultValue={i.quantity_kg} />)}
                  <Field label="No. kontainer" id={`c${o.id}`} name="c" /><Field label="No. seal" id={`s${o.id}`} name="s" /><Field label="Pelabuhan asal" id={`dp${o.id}`} name="dp" />
                  <Field label="Perusahaan pelayaran" id={`sc${o.id}`} name="sc" /><Field label="No. Bill of Lading" id={`bl${o.id}`} name="bl" /><Field label="Estimasi tiba" id={`eta${o.id}`} name="eta" type="date" />
                  <Button type="submit" className="sm:col-span-3">Simpan shipment</Button>
                </form>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
