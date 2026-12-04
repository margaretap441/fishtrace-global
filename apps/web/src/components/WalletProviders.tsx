"use client";
import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { chainRpcUrl } from "@/modules/chain/constants";

export function WalletProviders({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);
  return (
    <ConnectionProvider endpoint={chainRpcUrl()} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect={false}>{children}</WalletProvider>
    </ConnectionProvider>
  );
}
