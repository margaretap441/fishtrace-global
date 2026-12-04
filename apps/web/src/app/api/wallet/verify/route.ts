import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { buildLinkMessage, isValidSolanaAddress, verifyWalletSignature } from "@/modules/wallet/message";
import { audit } from "@/lib/audit";

const body = z.object({
  address: z.string().refine(isValidSolanaAddress),
  signature: z.string().min(80).max(100), // base64 of 64 bytes
});

export const POST = route(async (req: Request) => {
  rateLimit(clientKey(req, "wallet-verify"), 20, 15 * 60 * 1000);
  const user = await requireUser();
  const { address, signature } = body.parse(await req.json());
  const admin = createSupabaseAdmin();

  const { data: row } = await admin
    .from("wallet_connections").select("id,user_id,nonce,nonce_expires_at")
    .eq("wallet_address", address).eq("user_id", user.id).maybeSingle();
  if (!row?.nonce || !row.nonce_expires_at || new Date(row.nonce_expires_at) < new Date()) {
    throw new HttpError(400, "Nonce kedaluwarsa, minta ulang", "NONCE_EXPIRED");
  }

  const message = buildLinkMessage(user.id, address, row.nonce);
  if (!verifyWalletSignature(address, message, signature)) {
    throw new HttpError(401, "Tanda tangan tidak valid", "BAD_SIGNATURE");
  }

  const { count } = await admin
    .from("wallet_connections").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).not("verified_at", "is", null);

  const { error } = await admin.from("wallet_connections").update({
    verified_at: new Date().toISOString(), nonce: null, nonce_expires_at: null, is_primary: (count ?? 0) === 0,
  }).eq("id", row.id);
  if (error) throw error;

  await audit({ actorId: user.id, action: "WALLET_LINKED", entityType: "wallet_connection", entityId: row.id, after: { address } });
  return NextResponse.json({ data: { address, verified: true } });
});
