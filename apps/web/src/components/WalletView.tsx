"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Button, Card } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { api, post, useData } from "@/lib/client";

type WalletRow = { id: string; wallet_address: string; is_primary: boolean; verified_at: string };

export function WalletView() {
  const { wallets, wallet, select, connect, connected, publicKey, disconnect, signMessage } = useWallet();
  const { data, reload } = useData<WalletRow[]>("/api/wallet");
  const [stage, setStage] = useState<"idle" | "connecting" | "signing">("idle");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (stage === "connecting" && connected && publicKey) setStage("signing");
  }, [stage, connected, publicKey]);

  useEffect(() => {
    if (stage !== "signing" || !publicKey || !signMessage) return;
    let cancelled = false;
    (async () => {
      try {
        const address = publicKey.toBase58();
        const { message } = await api<{ message: string }>("/api/wallet/nonce", { method: "POST", body: JSON.stringify({ address }) });
        const signature = await signMessage(new TextEncoder().encode(message));
        await post("/api/wallet/verify", { address, signature: btoa(String.fromCharCode(...signature)) });
        if (!cancelled) { setMsg("Wallet berhasil ditautkan."); setStage("idle"); reload(); }
      } catch (e) {
        if (!cancelled) { setErr((e as Error).message); setStage("idle"); }
      }
    })();
    return () => { cancelled = true; };
  }, [stage, publicKey, signMessage, reload]);

  function link() {
    setErr(""); setMsg("");
    const adapter = wallets.find((w) => w.adapter.name === "Phantom") ?? wallets[0];
    if (!adapter) { setErr("Wallet Solana tidak ditemukan. Pasang Phantom atau wallet kompatibel."); return; }
    try {
      select(adapter.adapter.name);
      setStage("connecting");
      connect().catch((e: Error) => { setErr(e.message); setStage("idle"); });
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memilih wallet.");
      setStage("idle");
    }
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Wallet Solana</h1>
      <p className="mb-4 text-xs text-ocean-600">Anda hanya menandatangani pesan untuk membuktikan kepemilikan. FishTrace tidak pernah menyimpan private key dan tidak mewajibkan pembayaran kripto.</p>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={link} disabled={stage !== "idle"}>
            {stage === "idle" ? "Hubungkan wallet" : "Menunggu wallet..."}
          </Button>
          {isMounted && wallet && <span className="text-xs text-ocean-600">Terpilih: {wallet.adapter.name} {connected ? `(terhubung: ${publicKey?.toBase58()})` : ""}</span>}
          {isMounted && connected && <Button onClick={() => disconnect().catch(() => undefined)} className="bg-ocean-100 text-ocean-700 hover:bg-ocean-200">Putuskan</Button>}
        </div>
        <Notice error={err} ok={msg} />
        <ul className="mt-4 space-y-2 text-sm">
          {data?.length === 0 && <li className="text-ocean-600">Belum ada wallet tertaut.</li>}
          {data?.map((x) => <li key={x.id} className="break-all"><code>{x.wallet_address}</code>{x.is_primary && <span className="ml-2 text-xs text-teal-800">utama</span>}</li>)}
        </ul>
      </Card>
    </>
  );
}
