"use client";
import { useState } from "react";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Button } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { api, post } from "@/lib/client";
import { base64ToBytes } from "@/modules/chain/encoding";
import { explorerTxUrl } from "@/modules/chain/constants";

type Intent = {
  instruction: string;
  programId: string;
  keys: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
  data: string;
  walletAddress: string;
  pda: string | null;
  payloadHash: string;
  summary: string;
  cluster: string;
};

export function ChainAction({
  entityType, entityId, instruction, label, documentId, compact = false, onDone,
}: {
  entityType: "batch" | "order" | "shipment" | "document";
  entityId: string;
  instruction: string;
  label: string;
  documentId?: string;
  compact?: boolean;
  onDone?: () => void;
}) {
  const { connection } = useConnection();
  const { publicKey, signTransaction, connected } = useWallet();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [signature, setSignature] = useState("");

  async function run() {
    setBusy(true); setErr(""); setMsg(""); setSignature("");
    try {
      if (!connected || !publicKey || !signTransaction) throw new Error("Hubungkan wallet Solana terlebih dahulu.");
      const params = new URLSearchParams({ entityType, entityId, instruction });
      if (documentId) params.set("documentId", documentId);
      const intent = await api<Intent>(`/api/chain/intent?${params.toString()}`);
      if (intent.walletAddress !== publicKey.toBase58()) {
        throw new Error("Gunakan wallet yang sudah ditautkan ke akun ini.");
      }

      const ix = new TransactionInstruction({
        programId: new PublicKey(intent.programId),
        keys: intent.keys.map((k) => ({
          pubkey: new PublicKey(k.pubkey), isSigner: k.isSigner, isWritable: k.isWritable,
        })),
        data: Buffer.from(base64ToBytes(intent.data)),
      });
      const tx = new Transaction().add(ix);
      tx.feePayer = publicKey;
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;

      const signed = await signTransaction(tx);
      const sent = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false });
      await connection.confirmTransaction({ signature: sent, blockhash, lastValidBlockHeight }, "confirmed");
      await post("/api/chain/submit", {
        signature: sent, entityType, entityId, instruction, ...(documentId ? { documentId } : {}),
      });
      setSignature(sent);
      setMsg(`${intent.summary}. Terekam di ${intent.cluster}.`);
      onDone?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={compact ? "space-y-1" : "space-y-2 rounded-xl border border-ocean-100 bg-white p-4"}>
      {!compact && <p className="text-xs text-ocean-600">Tanda tangan transaksi diperlukan. Hanya hash dan status yang dikirim ke blockchain; tidak ada dokumen, foto, atau data pribadi.</p>}
      <Button onClick={run} disabled={busy} className={compact ? "px-3 py-1 text-xs" : ""}>
        {busy ? "Menunggu tanda tangan..." : label}
      </Button>
      <Notice error={err} ok={msg} />
      {signature && <a className="block break-all text-xs text-ocean-600 underline" href={explorerTxUrl(signature)} target="_blank" rel="noreferrer">{signature}</a>}
    </div>
  );
}
