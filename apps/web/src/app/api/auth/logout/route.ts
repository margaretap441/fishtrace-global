import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { createSupabaseServer } from "@/lib/supabase/server";

export const POST = route(async () => {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  return NextResponse.json({ data: { ok: true } });
});
