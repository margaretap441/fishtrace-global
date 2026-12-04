import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export async function audit(entry: {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}) {
  const { error } = await createSupabaseAdmin().from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    before_data: entry.before ?? null,
    after_data: entry.after ?? null,
    ip: entry.ip ?? null,
  });
  if (error) console.error("audit_log insert failed", error.message);
}
