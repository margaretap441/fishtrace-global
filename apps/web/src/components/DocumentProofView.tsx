"use client";
import { useState } from "react";
import { Button, Card, Field } from "@/components/ui";
import { api } from "@/lib/client";

type Proof = {
  allowed: true;
  documentHash: string;
  matches: Array<{ signature: string; programId: string; pdaAddress: string; cluster: string; blockTime: string | null }>;
};

export function DocumentProofView() {
  const [documentId, setDocumentId] = useState("");
  const [proof, setProof] = useState<Proof | null>(null);
  const [err, setErr] = useState("");

  async function check() {
    setErr(""); setProof(null);
    try {
      const data = await api<Proof>(`/api/chain/proof?documentId=${encodeURIComponent(documentId)}`);
      setProof(data);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Card title="Bandingkan hash dokumen dengan blockchain">
      <p className="mb-3 text-xs text-ocean-600">Hash dihitung dari file asli (SHA-256). Kecocokan membuktikan file tidak berubah sejak dicatat, bukan membuktikan isi dokumen benar.</p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Document ID (UUID)" id="proofDoc" value={documentId} onChange={(e) => setDocumentId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        <Button onClick={check} disabled={!documentId}>Periksa</Button>
      </div>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {proof && (
        <div className="mt-3 space-y-1 text-xs">
          <p className="break-all">SHA-256: <code>{proof.documentHash}</code></p>
          {proof.matches.length === 0 && <p>Belum ada hash dokumen ini di blockchain.</p>}
          {proof.matches.map((m) => <p key={m.signature} className="break-all">Tercatat di {m.cluster}: <code>{m.signature}</code></p>)}
        </div>
      )}
    </Card>
  );
}
