export const DEFAULT_PROGRAM_ID = "3kPkd4jA3nUZNzoLKH798AzM2DxFh1fN3Fb4hXWqKgEw";
export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";

export type Cluster = "devnet" | "localnet" | "mainnet-beta";

export function chainCluster(): Cluster {
  const raw = process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet";
  return raw === "localnet" || raw === "mainnet-beta" ? raw : "devnet";
}

export function chainProgramId(): string {
  return process.env.NEXT_PUBLIC_FISHTRACE_PROGRAM_ID || DEFAULT_PROGRAM_ID;
}

export function chainRpcUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  if (explicit) return explicit;
  if (chainCluster() === "localnet") return "http://127.0.0.1:8899";
  if (chainCluster() === "mainnet-beta") return "https://api.mainnet-beta.solana.com";
  return "https://api.devnet.solana.com";
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=${chainCluster()}`;
}

export function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=${chainCluster()}`;
}
