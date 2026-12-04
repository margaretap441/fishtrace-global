import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { HttpError, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { NONCE_TTL_MS, buildLinkMessage, isValidSolanaAddress } from "@/modules/wallet/message";

const body = z.object({ address: z.string().refine(isValidSolanaAddress, "Alamat Solana tidak valid") });

export const POST = route(async (req: Request) => {
  rateLimit(clientKey(req, "wallet-nonce"), 20, 15 * 60 * 1000);
  const user = await requireUser();
  const { address } = body.parse(await req.json());
  const admin = createSupabaseAdmin();

  const { data: existing } = await admin
    .from("wallet_connections").select("user_id,verified_at").eq("wallet_address", address).maybeSingle();
  if (existing && existing.user_id !== user.id) {
    throw new HttpError(409, "Wallet sudah dipakai akun lain", "WALLET_TAKEN");
  }

  const nonce = randomBytes(16).toString("hex");
  const expires = new Date(Date.now() + NONCE_TTL_MS).toISOString();
  const { error } = await admin.from("wallet_connections").upsert(
    { user_id: user.id, wallet_address: address, nonce, nonce_expires_at: expires },
    { onConflict: "wallet_address" },
  );
  if (error) throw error;

  return NextResponse.json({ data: { message: buildLinkMessage(user.id, address, nonce), expiresAt: expires } });
});
