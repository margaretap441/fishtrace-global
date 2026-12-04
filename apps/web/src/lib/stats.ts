import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

type Filter = [column: string, value: string];

/** Real counts from the database (no placeholder numbers). */
export async function count(table: string, filters: Filter[] = []) {
  let q = createSupabaseAdmin().from(table).select("id", { count: "exact", head: true });
  for (const [c, v] of filters) q = q.eq(c, v);
  const { count: n } = await q;
  return n ?? 0;
}
