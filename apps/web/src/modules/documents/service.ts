import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { sha256Hex } from "@/lib/hash";
import { safeFileName, validateUpload } from "@/lib/files";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth/session";
import type { UploadMeta } from "./schemas";

const BUCKET = "documents";

async function resolveTarget(user: SessionUser, meta: UploadMeta) {
  const db = createSupabaseAdmin();
  if (user.role === "EXPORTER") {
    const { data: exp } = await db.from("exporters").select("id").eq("user_id", user.id).maybeSingle();
    if (!exp) throw new HttpError(404, "Profil eksportir tidak ditemukan");
    if (meta.level === "EXPORTER") return { exporterId: exp.id as string, batchId: null, shipmentId: null };
    if (meta.level === "BATCH") {
      const { data } = await db.from("batches").select("id").eq("id", meta.batchId!).eq("exporter_id", exp.id).maybeSingle();
      if (!data) throw new HttpError(404, "Batch tidak ditemukan");
      return { exporterId: exp.id as string, batchId: meta.batchId!, shipmentId: null };
    }
    const { data } = await db.from("shipments").select("id").eq("id", meta.shipmentId!).eq("exporter_id", exp.id).maybeSingle();
    if (!data) throw new HttpError(404, "Shipment tidak ditemukan");
    return { exporterId: exp.id as string, batchId: null, shipmentId: meta.shipmentId! };
  }
  // IMPORTER: only shipment-level evidence (e.g. delivery receipt) for their own shipments
  if (user.role === "IMPORTER" && meta.level === "SHIPMENT") {
    const { data: imp } = await db.from("importers").select("id").eq("user_id", user.id).maybeSingle();
    const { data } = imp
      ? await db.from("shipments").select("id").eq("id", meta.shipmentId!).eq("importer_id", imp.id).maybeSingle()
      : { data: null };
    if (!data) throw new HttpError(404, "Shipment tidak ditemukan");
    return { exporterId: null, batchId: null, shipmentId: meta.shipmentId! };
  }
  throw new HttpError(403, "Tidak boleh mengunggah dokumen jenis ini", "FORBIDDEN");
}

export async function uploadDocument(user: SessionUser, meta: UploadMeta, file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = validateUpload(bytes, file.type);
  const target = await resolveTarget(user, meta);
  const sha256 = sha256Hex(bytes);
  const path = `${meta.level.toLowerCase()}/${user.id}/${randomUUID()}-${safeFileName(file.name)}`;
  const db = createSupabaseAdmin();

  const up = await db.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) throw up.error;

  const { data, error } = await db.from("documents").insert({
    level: meta.level, doc_type: meta.docType, owner_id: user.id,
    exporter_id: target.exporterId, batch_id: target.batchId, shipment_id: target.shipmentId,
    storage_path: path, file_name: safeFileName(file.name), mime_type: mime, size_bytes: bytes.length,
    sha256, access: meta.access, expiry_date: meta.expiryDate ?? null,
  }).select("id,doc_type,level,sha256,verification_status,uploaded_at").single();
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    throw error;
  }
  await audit({ actorId: user.id, action: "DOCUMENT_UPLOADED", entityType: "document", entityId: data.id, after: { level: meta.level, docType: meta.docType, sha256 } });
  return data;
}

/** Short-lived signed URL. Mirrors the RLS rule: owner, admin, or importer with an order on the batch. */
export async function createDocumentUrl(user: SessionUser, documentId: string) {
  const db = createSupabaseAdmin();
  const { data: doc } = await db.from("documents").select("id,owner_id,batch_id,access,storage_path").eq("id", documentId).maybeSingle();
  if (!doc) throw new HttpError(404, "Dokumen tidak ditemukan");

  let allowed = doc.owner_id === user.id || user.role === "ADMIN";
  if (!allowed && user.role === "IMPORTER" && doc.access === "ORDER_PARTIES" && doc.batch_id) {
    const { data: imp } = await db.from("importers").select("id").eq("user_id", user.id).maybeSingle();
    if (imp) {
      const { data } = await db.from("order_items").select("id, orders!inner(importer_id)")
        .eq("batch_id", doc.batch_id).eq("orders.importer_id", imp.id).limit(1);
      allowed = !!data?.length;
    }
  }
  if (!allowed) throw new HttpError(404, "Dokumen tidak ditemukan"); // same answer as missing: no existence leak

  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, 60);
  if (error) throw error;
  return { url: data.signedUrl, expiresInSeconds: 60 };
}
