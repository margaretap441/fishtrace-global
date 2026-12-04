import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const GET = route(async () => {
  await requireUser({ permission: "dispute:resolve" });
  const { data, error } = await createSupabaseAdmin().from("disputes")
    .select("id,reason,status,resolution_notes,created_at,orders(code),shipments(code)").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return NextResponse.json({ data });
});
