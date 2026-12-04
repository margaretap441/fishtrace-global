import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const GET = route(async () => {
  const user = await requireUser();
  const { data, error } = await createSupabaseAdmin().from("wallet_connections")
    .select("id,wallet_address,is_primary,verified_at").eq("user_id", user.id).not("verified_at", "is", null);
  if (error) throw error;
  return NextResponse.json({ data });
});
