"use client";
import { useState } from "react";
import { Card, Field } from "@/components/ui";
import { ChainAction } from "@/components/ChainAction";
import { ChainHistoryView } from "@/components/ChainHistoryView";

export default function Page() {
  const [batchId, setBatchId] = useState("");
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(batchId);
  return (
    <>
      <Card title="Catat verifikasi platform on-chain">
        <p className="mb-3 text-xs text-ocean-600">Verifikasi platform dibutuhkan sebelum batch dapat dicatat. Admin harus menggunakan wallet verifier yang terdaftar di program.</p>
        <Field label="Batch ID (UUID)" id="batchAnchor" value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        {valid && <div className="mt-3"><ChainAction entityType="batch" entityId={batchId} instruction="verify_batch" label="Catat verifikasi di Solana" /></div>}
      </Card>
      <div className="mt-5"><ChainHistoryView /></div>
    </>
  );
}
