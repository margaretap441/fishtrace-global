import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export async function notify(userId: string, type: string, title: string, body?: string, entity?: { type: string; id: string }) {
  const { error } = await createSupabaseAdmin().from("notifications").insert({
    user_id: userId, type, title, body: body ?? null, entity_type: entity?.type ?? null, entity_id: entity?.id ?? null,
  });
  if (error) console.error("notify failed", error.message);
}
