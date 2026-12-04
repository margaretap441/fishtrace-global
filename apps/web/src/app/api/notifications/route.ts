import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const GET = route(async () => {
  const user = await requireUser({ allowPending: true });
  const { data, error } = await createSupabaseAdmin().from("notifications")
    .select("id,type,title,body,entity_type,entity_id,read_at,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return NextResponse.json({ data });
});

/** Marks one notification (id) or all of the caller's unread notifications as read. */
export const POST = route(async (req: Request) => {
  const user = await requireUser({ allowPending: true });
  const { id } = z.object({ id: z.uuid().optional() }).parse(await req.json().catch(() => ({})));
  let q = createSupabaseAdmin().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  if (id) q = q.eq("id", id);
  const { error } = await q;
  if (error) throw error;
  return NextResponse.json({ data: { ok: true } });
});
