import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { mapDbError } from "@/lib/db-errors";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import type { Decision } from "./schemas";

const TABLE = { exporter: "exporters", vessel: "vessels", storage: "batch_storage_records" } as const;
const LABEL: Record<Decision["decision"], string> = {
  VERIFIED: "disetujui", REJECTED: "ditolak", REVISION_REQUIRED: "perlu revisi",
};

/**
 * Every decision records admin id, time, notes and reason, and appends to an immutable history
 * (batch_verifications / document_verifications / audit_logs). Nothing is overwritten silently.
 */
export async function decide(adminId: string, d: Decision) {
  const db = createSupabaseAdmin();
  let ownerUserId: string | null = null;
  let hash: string | undefined;

  if (d.entity === "batch") {
    const { data: b } = await db.from("batches").select("exporters(user_id)").eq("id", d.id).maybeSingle();
    if (!b) throw new HttpError(404, "Batch tidak ditemukan");
    const { data, error } = await db.rpc("decide_batch", {
      p_batch_id: d.id, p_admin_id: adminId, p_decision: d.decision, p_notes: d.notes ?? null, p_reason: d.reason ?? null,
    });
    if (error) mapDbError(error);
    hash = data as string;
    ownerUserId = (b as any).exporters?.user_id ?? null;
  } else if (d.entity === "document") {
    const { data: doc } = await db.from("documents").select("id,owner_id").eq("id", d.id).maybeSingle();
    if (!doc) throw new HttpError(404, "Dokumen tidak ditemukan");
    const { error: hErr } = await db.from("document_verifications").insert({
      document_id: d.id, admin_id: adminId, decision: d.decision, notes: d.notes ?? null, rejection_reason: d.reason ?? null,
    });
    if (hErr) throw hErr;
    const { error } = await db.from("documents").update({
      verification_status: d.decision, verified_by: adminId, verified_at: new Date().toISOString(),
      rejection_reason: d.decision === "VERIFIED" ? null : d.reason ?? null,
    }).eq("id", d.id);
    if (error) throw error;
    ownerUserId = doc.owner_id;
  } else {
    const table = TABLE[d.entity];
    const select = d.entity === "exporter" ? "id,user_id,verification_status"
      : d.entity === "vessel" ? "id,verification_status,exporters(user_id)" : "id,verification_status,batches(exporters(user_id))";
    const { data: row } = await db.from(table).select(select).eq("id", d.id).maybeSingle();
    if (!row) throw new HttpError(404, "Data tidak ditemukan");
    const patch: Record<string, unknown> = { verification_status: d.decision };
    if (d.entity !== "storage") Object.assign(patch, { verified_by: adminId, verified_at: new Date().toISOString() });
    const { error } = await db.from(table).update(patch).eq("id", d.id);
    if (error) throw error;
    const r = row as any;
    ownerUserId = r.user_id ?? r.exporters?.user_id ?? r.batches?.exporters?.user_id ?? null;
    await audit({
      actorId: adminId, action: `${d.entity.toUpperCase()}_${d.decision}`, entityType: d.entity, entityId: d.id,
      before: { status: r.verification_status }, after: { status: d.decision, notes: d.notes, reason: d.reason },
    });
  }

  if (d.entity === "batch" || d.entity === "document") {
    await audit({ actorId: adminId, action: `${d.entity.toUpperCase()}_${d.decision}`, entityType: d.entity, entityId: d.id, after: { notes: d.notes, reason: d.reason, hash } });
  }
  if (ownerUserId) {
    await notify(ownerUserId, `${d.entity}_${d.decision.toLowerCase()}`, `Pengajuan ${d.entity} ${LABEL[d.decision]}`, d.reason ?? d.notes, { type: d.entity, id: d.id });
  }
  return { entity: d.entity, id: d.id, decision: d.decision, metadataHash: hash ?? null };
}
