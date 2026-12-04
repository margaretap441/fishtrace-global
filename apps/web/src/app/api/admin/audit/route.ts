import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pageRange, pageSchema } from "@/lib/pagination";

export const GET = route(async (req: Request) => {
  await requireUser({ permission: "audit:read" });
  const p = pageSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const { from, to } = pageRange(p.page, p.pageSize);
  const { data, count, error } = await createSupabaseAdmin().from("audit_logs")
    .select("id,actor_id,action,entity_type,entity_id,created_at", { count: "exact" }).order("id", { ascending: false }).range(from, to);
  if (error) throw error;
  return NextResponse.json({ data: { items: data, page: p.page, pageSize: p.pageSize, total: count ?? 0 } });
});
