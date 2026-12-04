"use client";
import { useState } from "react";
import { Button, Card, Field, Select, yen } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { ChainAction } from "@/components/ChainAction";
import Link from "next/link";
import { post, upload, useData } from "@/lib/client";

function Panel({ b, onDone }: { b: any; onDone: () => void }) {
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); setMsg(ok); setErr(""); onDone(); } catch (e) { setErr((e as Error).message); setMsg(""); } };
  const fd = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return new FormData(e.currentTarget); };
  const editable = ["DRAFT", "REVISION_REQUIRED"].includes(b.status);

  return (
    <div className="mt-3 space-y-4 border-t border-ocean-100 pt-3 text-sm">
      <Notice error={err} ok={msg} />
      <form className="grid gap-2 sm:grid-cols-3" onSubmit={(e) => { const d = fd(e); run(() => upload({ level: "BATCH", batchId: b.id, docType: String(d.get("t")), access: "ORDER_PARTIES" }, d.get("f") as File), "Dokumen terunggah, menunggu verifikasi."); }}>
        <Select label="Dokumen batch" id={`dt${b.id}`} name="t"><option value="CATCH_EVIDENCE">Bukti tangkapan (foto)</option><option value="WEIGHING_PROOF">Bukti penimbangan</option><option value="TEMPERATURE_EVIDENCE">Bukti suhu</option><option value="OTHER">Lainnya</option></Select>
        <Field label="File" id={`df${b.id}`} name="f" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required />
        <div className="flex items-end"><Button type="submit">Unggah</Button></div>
      </form>
      <form className="grid gap-2 sm:grid-cols-4" onSubmit={(e) => { const d = fd(e); run(() => post(`/api/batches/${b.id}/storage`, { storageType: d.get("t"), state: d.get("s"), targetCelsius: d.get("c") || undefined, startedAt: new Date().toISOString() }), "Catatan storage ditambahkan."); }}>
        <Field label="Jenis storage" id={`st${b.id}`} name="t" placeholder="Reefer container" required />
        <Select label="Kondisi" id={`ss${b.id}`} name="s"><option value="FROZEN">Beku</option><option value="FRESH">Segar</option></Select>
        <Field label="Target °C" id={`sc${b.id}`} name="c" type="number" step="any" />
        <div className="flex items-end"><Button type="submit">Tambah storage</Button></div>
      </form>
      {b.batch_storage_records.length > 0 && (
        <form className="grid gap-2 sm:grid-cols-4" onSubmit={(e) => { const d = fd(e); run(() => post(`/api/storage/${d.get("r")}/temperature`, { actualCelsius: d.get("a"), recordedAt: new Date().toISOString() }), "Suhu dicatat."); }}>
          <Select label="Catatan storage" id={`tr${b.id}`} name="r">{b.batch_storage_records.map((r: any) => <option key={r.id} value={r.id}>{r.storage_type} ({r.verification_status})</option>)}</Select>
          <Field label="Suhu aktual °C" id={`ta${b.id}`} name="a" type="number" step="any" required />
          <div className="flex items-end"><Button type="submit">Catat suhu</Button></div>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {editable && <Button className="bg-ocean-900" onClick={() => run(() => post(`/api/batches/${b.id}/submit`), "Batch diajukan untuk verifikasi.")}>Ajukan verifikasi</Button>}
        <span className="text-xs text-ocean-600">Dokumen: {b.documents.map((d: any) => `${d.doc_type} (${d.verification_status})`).join(", ") || "belum ada"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-ocean-100 pt-3">
        <ChainAction entityType="batch" entityId={b.id} instruction="register_batch" label="Catat batch on-chain" compact onDone={onDone} />
        {!editable && <ChainAction entityType="batch" entityId={b.id} instruction="update_batch_status" label="Sinkron status on-chain" compact onDone={onDone} />}
        {["READY_FOR_LISTING", "LISTED"].includes(b.status) && <ChainAction entityType="batch" entityId={b.id} instruction="list_batch" label="Catat listing on-chain" compact onDone={onDone} />}
        <Link className="text-xs text-ocean-600 underline" href={`/trace/${b.code}`}>Halaman traceability & QR</Link>
      </div>
      {b.status === "VERIFIED" && (
        <form className="grid gap-2 sm:grid-cols-3" onSubmit={(e) => { const d = fd(e); run(() => post(`/api/batches/${b.id}/listing`, { pricePerKg: d.get("p"), minOrderKg: d.get("m") }), "Batch tayang di marketplace."); }}>
          <Field label="Harga ¥/kg" id={`lp${b.id}`} name="p" type="number" min={1} step={1} required />
          <Field label="Minimum order (kg)" id={`lm${b.id}`} name="m" type="number" min={1} step="any" defaultValue={10} required />
          <div className="flex items-end"><Button type="submit">Tayangkan</Button></div>
        </form>
      )}
    </div>
  );
}

export default function Batches() {
  const { data, error, reload } = useData<any[]>("/api/batches");
  const vessels = useData<any[]>("/api/vessels");
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [show, setShow] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await post("/api/batches", { vesselId: d.vessel, productForm: d.form, totalWeightKg: d.weight,
        catch: { speciesName: d.species, catchDate: d.date, generalOrigin: d.origin, fishingMethod: d.method || undefined, landingPort: d.port || undefined } });
      setShow(false); setErr(""); reload();
    } catch (x) { setErr((x as Error).message); }
  }
  return (
    <>
      <div className="mb-4 flex items-center justify-between"><h1 className="text-xl font-bold">Batch tangkapan</h1><Button onClick={() => setShow(!show)}>{show ? "Tutup" : "Batch baru"}</Button></div>
      <Notice error={error || err} />
      {show && (
        <Card title="Batch baru">
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-3">
            <Select label="Kapal" id="bv" name="vessel" required>{vessels.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
            <Select label="Bentuk produk" id="bf" name="form"><option value="FROZEN_WHOLE">Beku utuh</option><option value="FRESH_WHOLE">Segar utuh</option></Select>
            <Field label="Total berat (kg)" id="bw" name="weight" type="number" step="any" min={1} required />
            <Field label="Spesies" id="bs" name="species" placeholder="Yellowfin Tuna" required />
            <Field label="Tanggal tangkap" id="bd" name="date" type="date" required />
            <Field label="Asal umum (wilayah)" id="bo" name="origin" required />
            <Field label="Alat tangkap" id="bm" name="method" /><Field label="Pelabuhan pendaratan" id="bp" name="port" />
            <div className="flex items-end"><Button type="submit">Buat batch</Button></div>
          </form>
          {vessels.data?.length === 0 && <p className="mt-2 text-sm text-amber-700">Daftarkan kapal terlebih dahulu.</p>}
        </Card>
      )}
      <div className="mt-4 space-y-3">
        {data?.length === 0 && <p className="text-sm text-ocean-600">Belum ada batch.</p>}
        {data?.map((b) => (
          <Card key={b.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-semibold">{b.code} · {b.batch_catches?.species_name}</p>
                <p className="text-xs text-ocean-600">{b.total_weight_kg} kg · tersedia {b.available_kg} · reserved {b.reserved_kg} · terjual {b.sold_kg}</p></div>
              <div className="flex items-center gap-2"><Status s={b.status} /><Button className="bg-ocean-900" onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? "Tutup" : "Kelola"}</Button></div>
            </div>
            {open === b.id && <Panel b={b} onDone={reload} />}
          </Card>
        ))}
      </div>
    </>
  );
}
