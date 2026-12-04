"use client";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Field, yen } from "@/components/ui";
import Link from "next/link";

type Item = {
  id: string; price_per_kg: number; min_order_kg: number;
  batches: { id: string; code: string; product_form: string; available_kg: number;
    batch_catches: { species_name: string; general_origin: string; catch_date: string };
    exporters: { company_name: string } };
};

export default function Marketplace() {
  const [f, setF] = useState({ species: "", origin: "", productForm: "", sort: "newest" });
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState("");
  const [offerFor, setOfferFor] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const res = await fetch(`/api/marketplace?${qs}`);
    const j = await res.json();
    if (!res.ok) { setErr(j.error?.message ?? "Gagal memuat"); return; }
    setErr(""); setItems(j.data.items);
  }, [f]);
  useEffect(() => { load(); }, [load]);

  async function offer(e: React.FormEvent<HTMLFormElement>, batchId: string) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/offers", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batchId, quantityKg: d.qty, pricePerKg: d.price, destinationCountry: d.country, destinationPort: d.port || undefined }) });
    const j = await res.json();
    setMsg(res.ok ? "Penawaran terkirim ke eksportir." : j.error?.message ?? "Gagal");
    if (res.ok) setOfferFor(null);
  }

  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Marketplace</h1>
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Spesies" id="sp" value={f.species} onChange={(e) => setF({ ...f, species: e.target.value })} placeholder="Yellowfin" />
          <Field label="Asal" id="or" value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })} placeholder="Laut Banda" />
          <label className="block text-sm font-medium">Bentuk
            <select className="mt-1 block w-full rounded-lg border border-ocean-100 px-3 py-2 text-sm" value={f.productForm} onChange={(e) => setF({ ...f, productForm: e.target.value })}>
              <option value="">Semua</option><option value="FRESH_WHOLE">Segar utuh</option><option value="FROZEN_WHOLE">Beku utuh</option>
            </select></label>
          <label className="block text-sm font-medium">Urutkan
            <select className="mt-1 block w-full rounded-lg border border-ocean-100 px-3 py-2 text-sm" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
              <option value="newest">Terbaru</option><option value="price_asc">Harga terendah</option><option value="price_desc">Harga tertinggi</option>
            </select></label>
        </div>
      </Card>
      {msg && <p role="status" className="mt-3 text-sm text-teal-800">{msg}</p>}
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {items?.length === 0 && <p className="text-sm text-ocean-600">Belum ada produk yang cocok.</p>}
        {items?.map((i) => (
          <Card key={i.id}>
            <div className="flex items-start justify-between">
              <div><h3 className="font-semibold">{i.batches.batch_catches.species_name}</h3>
                <p className="text-xs text-ocean-600">{i.batches.code} · {i.batches.exporters.company_name}</p>
                <Link className="text-xs text-ocean-600 underline" href={`/trace/${i.batches.code}`}>Lihat traceability</Link></div>
              <Badge t="ok">Terverifikasi platform</Badge>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-1 text-sm">
              <dt className="text-ocean-600">Asal</dt><dd>{i.batches.batch_catches.general_origin}</dd>
              <dt className="text-ocean-600">Tersedia</dt><dd>{i.batches.available_kg} kg (min {i.min_order_kg} kg)</dd>
              <dt className="text-ocean-600">Harga</dt><dd className="font-semibold">{yen(i.price_per_kg)}/kg</dd>
            </dl>
            {offerFor === i.batches.id ? (
              <form onSubmit={(e) => offer(e, i.batches.id)} className="mt-3 grid grid-cols-2 gap-2">
                <Field label="Jumlah (kg)" id={`q${i.id}`} name="qty" type="number" min={i.min_order_kg} step="any" required />
                <Field label="Harga ¥/kg" id={`p${i.id}`} name="price" type="number" min={1} step={1} defaultValue={i.price_per_kg} required />
                <Field label="Negara tujuan" id={`c${i.id}`} name="country" maxLength={2} defaultValue="JP" required />
                <Field label="Pelabuhan" id={`t${i.id}`} name="port" />
                <Button type="submit" className="col-span-2">Kirim penawaran</Button>
              </form>
            ) : <Button className="mt-3" onClick={() => setOfferFor(i.batches.id)}>Buat penawaran</Button>}
          </Card>
        ))}
      </div>
    </>
  );
}
