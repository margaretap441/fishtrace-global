"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Badge, Card } from "@/components/ui";
import { explorerTxUrl } from "@/modules/chain/constants";

type TraceData = {
  batchId: string;
  species: string;
  scientificName: string | null;
  productForm: string;
  catchDate: string;
  generalOrigin: string;
  fisheryManagementArea: string | null;
  fishingMethod: string | null;
  landingPort: string | null;
  vessel: { code: string; name: string } | null;
  batchVerification: { decision: string; verifiedAt: string; metadataHash: string } | null;
  storage: Array<{ storageType: string; state: string; method: string | null; targetCelsius: string | null; startedAt: string; endedAt: string | null }>;
  temperature: { count: number; minCelsius: string; maxCelsius: string; avgCelsius: string } | null;
  documentSummary: { verifiedCount: number; levels: string[] };
  blockchainProof: Array<{ instruction: string; signature: string; payloadHash: string; pdaAddress: string; blockTime: string; cluster: string }>;
  shipments: Array<{ shipmentId: string; status: string }>;
  notice: string;
};

export function TraceView({ data }: { data: TraceData }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(window.location.href, { width: 180, margin: 1 }).then(setQr).catch(() => undefined);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-ocean-600">Batch ID</p>
          <p className="font-mono text-xl font-bold">{data.batchId}</p>
        </div>
        {qr && <img src={qr} alt={`QR Code ${data.batchId}`} className="h-44 w-44 rounded-lg border border-ocean-100" />}
      </div>

      <Card title="Informasi tangkapan">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Row label="Spesies" value={data.species} />
          <Row label="Nama ilmiah" value={data.scientificName} />
          <Row label="Bentuk produk" value={data.productForm} />
          <Row label="Tanggal tangkap" value={data.catchDate} />
          <Row label="Asal umum" value={data.generalOrigin} />
          <Row label="Wilayah pengelolaan" value={data.fisheryManagementArea} />
          <Row label="Metode tangkap" value={data.fishingMethod} />
          <Row label="Pelabuhan pendaratan" value={data.landingPort} />
          <Row label="Kapal" value={data.vessel ? `${data.vessel.code} · ${data.vessel.name}` : null} />
        </dl>
      </Card>

      <Card title="Verifikasi platform">
        {data.batchVerification ? (
          <div className="space-y-1 text-sm">
            <Badge t="ok">{data.batchVerification.decision}</Badge>
            <p className="text-xs text-ocean-600">Diverifikasi: {new Date(data.batchVerification.verifiedAt).toLocaleString("id-ID")}</p>
            <p className="break-all font-mono text-xs">metadata hash: {data.batchVerification.metadataHash}</p>
          </div>
        ) : <p className="text-sm text-ocean-600">Batch belum diverifikasi.</p>}
        <p className="mt-3 text-xs text-ocean-600">{data.notice}</p>
      </Card>

      <Card title="Penyimpanan dan rantai dingin">
        {data.storage.length === 0 && <p className="text-sm text-ocean-600">Belum ada catatan terverifikasi.</p>}
        <div className="space-y-2">
          {data.storage.map((s, i) => (
            <div key={i} className="rounded-lg border border-ocean-100 p-3 text-sm">
              <p className="font-medium">{s.storageType} · {s.state}</p>
              <p className="text-xs text-ocean-600">{s.method ?? "-"} · target {s.targetCelsius ?? "-"} °C · {new Date(s.startedAt).toLocaleString("id-ID")} sampai {s.endedAt ? new Date(s.endedAt).toLocaleString("id-ID") : "berjalan"}</p>
            </div>
          ))}
        </div>
        {data.temperature && data.temperature.count > 0 && (
          <p className="mt-3 text-sm">Suhu: {data.temperature.count} catatan · min {data.temperature.minCelsius} °C · maks {data.temperature.maxCelsius} °C · rata-rata {data.temperature.avgCelsius} °C</p>
        )}
      </Card>

      <Card title="Dokumen dan pengiriman">
        <p className="text-sm">Dokumen terverifikasi: {data.documentSummary.verifiedCount}</p>
        <p className="text-sm">Pengiriman: {data.shipments.map((s) => `${s.shipmentId} (${s.status})`).join(", ") || "belum ada"}</p>
      </Card>

      <Card title="Bukti blockchain">
        {data.blockchainProof.length === 0 && <p className="text-sm text-ocean-600">Belum ada bukti on-chain.</p>}
        <ul className="space-y-2 text-xs">
          {data.blockchainProof.map((tx) => (
            <li key={tx.signature} className="break-all">
              <code>{tx.instruction}</code> · <a className="text-ocean-600 underline" href={explorerTxUrl(tx.signature)} target="_blank" rel="noreferrer">{tx.signature}</a>
              <div>hash: <code>{tx.payloadHash}</code></div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ocean-600">Blockchain membuktikan integritas dan riwayat pencatatan, bukan kebenaran informasi awal.</p>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return <div><dt className="text-xs text-ocean-600">{label}</dt><dd className="font-medium">{value ?? "-"}</dd></div>;
}
