"use client";
import { Badge, Card } from "@/components/ui";
import { useData } from "@/lib/client";
import { explorerTxUrl, explorerAddressUrl } from "@/modules/chain/constants";
import { ChainAction } from "./ChainAction";

type Tx = {
  id: string;
  entity_type: string;
  entity_id: string;
  instruction: string;
  signature: string;
  program_id: string;
  pda_address: string | null;
  payload_hash: string | null;
  wallet_address: string;
  cluster: string;
  status: string;
  slot: number | null;
  block_time: string | null;
  created_at: string;
};

export function ChainHistoryView({ entityType, entityId, anchor }: {
  entityType?: string; entityId?: string; anchor?: { entityType: "batch" | "order" | "shipment" | "document"; entityId: string; instruction: string; label: string };
} = {}) {
  const params = new URLSearchParams();
  if (entityType) params.set("entityType", entityType);
  if (entityId) params.set("entityId", entityId);
  const { data, error } = useData<Tx[]>(`/api/chain/history${params.size ? `?${params.toString()}` : ""}`);

  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Riwayat Blockchain</h1>
      <p className="mb-4 text-xs text-ocean-600">Bukti integritas dan riwayat pencatatan. Blockchain tidak membuktikan kebenaran data awal.</p>
      {anchor && <div className="mb-4"><ChainAction {...anchor} /></div>}
      <Card>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {data?.length === 0 && <p className="text-sm text-ocean-600">Belum ada transaksi on-chain.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-ocean-600"><tr><th className="py-2">Waktu</th><th>Instruksi</th><th>Status</th><th>Cluster</th><th>Hash / Signature</th></tr></thead>
            <tbody>
              {data?.map((tx) => (
                <tr key={tx.id} className="border-t border-ocean-100 align-top">
                  <td className="py-2">{new Date(tx.block_time ?? tx.created_at).toLocaleString("id-ID")}</td>
                  <td><code>{tx.instruction}</code></td>
                  <td><Badge t={tx.status === "CONFIRMED" ? "ok" : tx.status === "FAILED" ? "bad" : "warn"}>{tx.status}</Badge></td>
                  <td>{tx.cluster}</td>
                  <td className="break-all">
                    <a className="text-ocean-600 underline" href={explorerTxUrl(tx.signature)} target="_blank" rel="noreferrer">{tx.signature}</a>
                    {tx.payload_hash && <div className="text-ocean-600">hash: <code>{tx.payload_hash}</code></div>}
                    {tx.pda_address && <div><a className="text-ocean-600 underline" href={explorerAddressUrl(tx.pda_address)} target="_blank" rel="noreferrer">PDA</a></div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
