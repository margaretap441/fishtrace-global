import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

const Q = {
  batch: { t: "batches", s: "id,code,total_weight_kg,batch_catches(species_name),exporters(company_name)", f: ["status", "PENDING_VERIFICATION"] },
  exporter: { t: "exporters", s: "id,company_name,nib", f: ["verification_status", "PENDING_VERIFICATION"] },
  vessel: { t: "vessels", s: "id,name,registration_number,exporters(company_name)", f: ["verification_status", "PENDING_VERIFICATION"] },
  document: { t: "documents", s: "id,doc_type,level,file_name,sha256", f: ["verification_status", "PENDING_VERIFICATION"] },
  storage: { t: "batch_storage_records", s: "id,storage_type,state,batches(code)", f: ["verification_status", "PENDING_VERIFICATION"] },
} as const;
export type QueueEntity = keyof typeof Q;
export const QUEUE_ENTITIES = Object.keys(Q) as QueueEntity[];

/** Pending items for the admin queue, normalised to {id,title,subtitle}. */
export async function pendingQueue(entity: QueueEntity) {
  const c = Q[entity];
  const { data, error } = await createSupabaseAdmin().from(c.t).select(c.s).eq(c.f[0], c.f[1]).order("created_at").limit(50);
  if (error) throw error;
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    title: entity === "batch" ? `${r.code} · ${r.batch_catches?.species_name ?? "-"}` : entity === "exporter" ? r.company_name
      : entity === "vessel" ? `${r.name} (${r.registration_number})` : entity === "document" ? `${r.doc_type} · ${r.file_name}`
      : `Storage ${r.storage_type} · ${r.batches?.code}`,
    subtitle: entity === "batch" ? `${r.total_weight_kg} kg · ${r.exporters?.company_name}` : entity === "exporter" ? `NIB: ${r.nib ?? "-"}`
      : entity === "vessel" ? r.exporters?.company_name : entity === "document" ? `SHA-256 ${String(r.sha256).slice(0, 16)}...` : r.state,
  }));
}
