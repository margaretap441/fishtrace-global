import "server-only";
import { Connection } from "@solana/web3.js";
import bs58 from "bs58";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { HttpError } from "@/lib/http";
import { audit } from "@/lib/audit";
import { chainCluster, chainProgramId, chainRpcUrl, explorerTxUrl } from "./constants";
import { bytesToBase64 } from "./encoding";
import { buildIntent, type ChainEntityType, type ChainIntent } from "./payload";
import type { SessionUser } from "@/lib/auth/session";

type SubmitInput = {
  signature: string;
  entityType: ChainEntityType;
  entityId: string;
  instruction: ChainIntent["instruction"];
  documentId?: string;
};

const db = () => createSupabaseAdmin();

export function getChainConfig() {
  return {
    programId: chainProgramId(),
    cluster: chainCluster(),
    rpcUrl: chainRpcUrl(),
    explorerTx: (signature: string) => explorerTxUrl(signature),
  };
}

export async function verifiedWallets(userId: string): Promise<string[]> {
  const { data } = await db().from("wallet_connections")
    .select("wallet_address").eq("user_id", userId).not("verified_at", "is", null);
  return (data ?? []).map((row) => row.wallet_address);
}

type NormalizedTransaction = {
  data: string;
  accountKeys: string[];
  accountIndexes: number[];
  isSigner: (index: number) => boolean;
};

function normalizeTransaction(response: any): NormalizedTransaction | null {
  const message = response?.transaction?.message;
  if (!message) return null;
  const accountKeys: any[] = message.accountKeys ?? message.getAccountKeys()?.staticAccountKeys ?? [];
  const instructions: any[] = ("compiledInstructions" in message && message.compiledInstructions)
    ? message.compiledInstructions
    : message.instructions ?? [];

  for (const ix of instructions) {
    if (accountKeys[ix.programIdIndex]?.toBase58?.() !== chainProgramId()) continue;
    const raw = ix.data instanceof Uint8Array ? ix.data : bs58.decode(ix.data);
    return {
      data: bytesToBase64(raw),
      accountKeys: accountKeys.map((key) => key.toBase58()),
      accountIndexes: ix.accountKeyIndexes ?? ix.accounts ?? [],
      isSigner: (index: number) => typeof message.isAccountSigner === "function" && message.isAccountSigner(index),
    };
  }
  return null;
}

export async function submitSignedTransaction(user: SessionUser, input: SubmitInput) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(input.signature)) {
    throw new HttpError(422, "Signature tidak valid", "VALIDATION");
  }

  const intent = await buildIntent(user, {
    entityType: input.entityType,
    entityId: input.entityId,
    instruction: input.instruction,
    documentId: input.documentId,
  });

  const connection = new Connection(chainRpcUrl(), "confirmed");
  const response = await connection.getTransaction(input.signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!response || response.meta?.err) {
    throw new HttpError(400, "Transaksi tidak ditemukan atau gagal di cluster", "TX_NOT_CONFIRMED");
  }

  const normalized = normalizeTransaction(response);
  if (!normalized) throw new HttpError(400, "Transaksi tidak memanggil program FishTrace", "WRONG_PROGRAM");
  if (normalized.data !== intent.data) {
    throw new HttpError(400, "Data transaksi tidak sesuai dengan catatan server", "PAYLOAD_MISMATCH");
  }

  for (const expected of intent.keys) {
    const index = normalized.accountIndexes.findIndex((i) => normalized.accountKeys[i] === expected.pubkey);
    if (index < 0) throw new HttpError(400, "Akun transaksi tidak lengkap", "ACCOUNT_MISMATCH");
    if (expected.isSigner && !normalized.isSigner(normalized.accountIndexes[index])) {
      throw new HttpError(400, "Penandatangan transaksi tidak sesuai", "SIGNER_MISMATCH");
    }
  }

  const { data: existing } = await db().from("blockchain_transactions")
    .select("*").eq("signature", input.signature).maybeSingle();
  if (existing) return existing;

  const { data, error } = await db().from("blockchain_transactions").upsert({
    entity_type: intent.entityType,
    entity_id: intent.entityId,
    instruction: intent.instruction,
    signature: input.signature,
    program_id: intent.programId,
    pda_address: intent.pda,
    payload_hash: intent.payloadHash,
    wallet_address: intent.walletAddress,
    cluster: intent.cluster,
    status: "CONFIRMED",
    slot: response.slot,
    block_time: response.blockTime ? new Date(response.blockTime * 1000).toISOString() : null,
    error: null,
  }, { onConflict: "signature" }).select().single();
  if (error) throw error;

  await audit({
    actorId: user.id,
    action: "CHAIN_TX_RECORDED",
    entityType: intent.entityType,
    entityId: intent.entityId,
    after: { instruction: intent.instruction, signature: input.signature, payloadHash: intent.payloadHash },
  });

  return { ...data, explorerUrl: explorerTxUrl(input.signature) };
}

export async function chainHistory(user: SessionUser, entityType?: string, entityId?: string) {
  let query = db().from("blockchain_transactions")
    .select("id,entity_type,entity_id,instruction,signature,program_id,pda_address,payload_hash,wallet_address,cluster,status,slot,block_time,error,created_at")
    .order("created_at", { ascending: false }).limit(200);

  if (user.role !== "ADMIN") {
    const wallets = await verifiedWallets(user.id);
    if (!wallets.length) return [];
    query = query.in("wallet_address", wallets);
  }
  if (entityType) query = query.eq("entity_type", entityType);
  if (entityId) query = query.eq("entity_id", entityId);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function publicTraceability(code: string) {
  const { data, error } = await db().rpc("public_traceability", { p_code: code });
  if (error) throw error;
  if (!data) throw new HttpError(404, "Batch tidak ditemukan");
  return data as Record<string, unknown>;
}

export type ChainDocumentProof = {
  allowed: boolean;
  documentHash?: string | null;
  matches?: Array<{
    signature: string;
    programId: string;
    pdaAddress: string;
    cluster: string;
    blockTime: string | null;
  }>;
};

export async function documentProof(documentId: string): Promise<ChainDocumentProof> {
  const parsed = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId);
  if (!parsed) throw new HttpError(422, "ID dokumen tidak valid", "VALIDATION");

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.rpc("chain_document_proof", { p_document_id: documentId });
  if (error) throw error;

  const result = data as ChainDocumentProof | null;
  if (result == null) throw new HttpError(404, "Dokumen tidak ditemukan", "NOT_FOUND");
  if (result.allowed !== true) throw new HttpError(403, "Tidak punya izin", "FORBIDDEN");
  return result;
}
