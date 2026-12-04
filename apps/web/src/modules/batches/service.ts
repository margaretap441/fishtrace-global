import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { mapDbError } from "@/lib/db-errors";
import { audit } from "@/lib/audit";
import type { z } from "zod";
import type { createBatchSchema, listingSchema, storageSchema, temperatureSchema } from "./schemas";

type CreateBatch = z.infer<typeof createBatchSchema>;

export async function createBatch(userId: string, exporterId: string, input: CreateBatch) {
  const c = input.catch;
  const { data, error } = await createSupabaseAdmin().rpc("create_batch", {
    p_exporter_id: exporterId, p_vessel_id: input.vesselId, p_form: input.productForm, p_total: input.totalWeightKg,
    p_catch: {
      species_name: c.speciesName, scientific_name: c.scientificName, catch_date: c.catchDate, catch_time: c.catchTime,
      catch_lat: c.catchLat, catch_lng: c.catchLng, general_origin: c.generalOrigin,
      fishery_management_area: c.fisheryManagementArea, fishing_method: c.fishingMethod, fish_count: c.fishCount,
      avg_weight_kg: c.avgWeightKg, product_condition: c.productCondition, landing_date: c.landingDate, landing_port: c.landingPort,
    },
  });
  if (error) mapDbError(error);
  await audit({ actorId: userId, action: "BATCH_CREATED", entityType: "batch", entityId: data });
  return data as string;
}

export async function submitBatch(userId: string, exporterId: string, batchId: string) {
  const { error } = await createSupabaseAdmin().rpc("submit_batch", { p_batch_id: batchId, p_exporter_id: exporterId });
  if (error) mapDbError(error);
  await audit({ actorId: userId, action: "BATCH_SUBMITTED", entityType: "batch", entityId: batchId });
}

export async function publishListing(userId: string, exporterId: string, batchId: string, input: z.infer<typeof listingSchema>) {
  const { data, error } = await createSupabaseAdmin().rpc("publish_listing", {
    p_batch_id: batchId, p_exporter_id: exporterId, p_price: input.pricePerKg, p_currency: input.currency, p_min_kg: input.minOrderKg,
  });
  if (error) mapDbError(error);
  await audit({ actorId: userId, action: "BATCH_LISTED", entityType: "batch", entityId: batchId, after: input });
  return data as string;
}

async function assertOwnsBatch(exporterId: string, batchId: string) {
  const { data } = await createSupabaseAdmin().from("batches").select("id").eq("id", batchId).eq("exporter_id", exporterId).maybeSingle();
  if (!data) throw new HttpError(404, "Batch tidak ditemukan");
}

export async function addStorageRecord(userId: string, exporterId: string, batchId: string, i: z.infer<typeof storageSchema>) {
  await assertOwnsBatch(exporterId, batchId);
  const { data, error } = await createSupabaseAdmin().from("batch_storage_records").insert({
    batch_id: batchId, storage_type: i.storageType, container_number: i.containerNumber ?? null, storage_location: i.storageLocation ?? null,
    storage_method: i.storageMethod ?? null, state: i.state, target_celsius: i.targetCelsius ?? null, seal_number: i.sealNumber ?? null,
    started_at: i.startedAt, ended_at: i.endedAt ?? null,
  }).select().single();
  if (error) mapDbError(error);
  await audit({ actorId: userId, action: "STORAGE_RECORDED", entityType: "storage_record", entityId: data.id });
  return data;
}

export async function addTemperatureLog(userId: string, exporterId: string, storageId: string, i: z.infer<typeof temperatureSchema>) {
  const db = createSupabaseAdmin();
  const { data: rec } = await db.from("batch_storage_records").select("id,batches!inner(exporter_id)").eq("id", storageId).eq("batches.exporter_id", exporterId).maybeSingle();
  if (!rec) throw new HttpError(404, "Catatan penyimpanan tidak ditemukan");
  const { data, error } = await db.from("temperature_logs").insert({
    storage_record_id: storageId, recorded_at: i.recordedAt, actual_celsius: i.actualCelsius,
    evidence_document_id: i.evidenceDocumentId ?? null, source: "MANUAL",
  }).select().single();
  if (error) mapDbError(error);
  return data;
}
