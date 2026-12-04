"use client";
import { useState } from "react";
import { Button, Card, yen } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";
import { ChainAction } from "@/components/ChainAction";

export default function Orders() {
  const { data, error, reload } = useData<{ items: any[] }>("/api/orders");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); setMsg(ok); setErr(""); reload(); } catch (e) { setErr((e as Error).message); }
  }
  const pay = (o: any) => {
    const ref = window.prompt(`Catat transfer sebesar ${yen(o.total_price)}. Masukkan nomor referensi transfer:`);
    if (ref) run(() => post(`/api/orders/${o.id}/payments`, { amount: o.total_price, reference: ref }), "Pembayaran dicatat, menunggu konfirmasi eksportir.");
  };

  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Pesanan</h1>
      <p className="mb-4 text-xs text-ocean-600">Pembayaran dicatat sebagai transfer bank biasa. Jangan memasukkan nomor rekening di kolom referensi.</p>
      <Notice error={error || err} ok={msg} />
      <div className="space-y-3">
        {data?.items.length === 0 && <p className="text-sm text-ocean-600">Belum ada pesanan.</p>}
        {data?.items.map((o) => {
          const open = o.order_status === "CREATED";
          return (
            <Card key={o.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-semibold">{o.code}</p><p className="text-sm">{yen(o.total_price)} · {o.destination_country}</p></div>
                <div className="flex gap-2"><Status s={o.order_status} /><Status s={o.payment_status} /></div>
              </div>
              <ul className="mt-2 text-sm text-ocean-700">
                {o.order_items.map((i: any) => <li key={i.id}>{i.quantity_kg} kg × {yen(i.price_per_kg)}/kg <span className="text-xs">({i.reservation_status})</span></li>)}
              </ul>
              <div className="mt-3"><ChainAction entityType="order" entityId={o.id} instruction="create_order_reference" label="Buat referensi order on-chain" compact onDone={reload} /></div>
              {open && (
                <div className="mt-3 flex gap-2">
                  {["UNPAID", "FAILED"].includes(o.payment_status) && <Button onClick={() => pay(o)}>Catat pembayaran</Button>}
                  {o.payment_status !== "PENDING_CONFIRMATION" && (
                    <Button className="bg-red-700 hover:bg-red-800" onClick={() => window.confirm("Batalkan pesanan ini?") && run(() => post(`/api/orders/${o.id}/cancel`, {}), "Pesanan dibatalkan, stok dikembalikan.")}>Batalkan</Button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
