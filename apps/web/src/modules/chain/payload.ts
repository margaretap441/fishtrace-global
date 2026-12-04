import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { canonicalHash } from "./crypto";
import { encodeInstruction, type ChainInstruction, type InstructionArgs } from "./encoding";
import { buildAccounts, type ChainAccountMeta } from "./instruction";
import { DB_BATCH_TO_ONCHAIN, DB_SHIPMENT_TO_ONCHAIN } from "./statuses";
import { chainCluster, chainProgramId, chainRpcUrl } from "./constants";
import type { SessionUser } from "@/lib/auth/session";

export type ChainEntityType = "batch" | "order" | "shipment" | "document";

export type ChainIntentInput = {
  entityType: ChainEntityType;
  entityId: string;
  instruction: ChainInstruction;
  documentId?: string;
};

export type ChainIntent = {
  entityType: ChainEntityType;
  entityId: string;
  instruction: ChainInstruction;
  args: InstructionArgs;
  programId: string;
  cluster: string;
  rpcUrl: string;
  pda: string | null;
  payloadHash: string;
  walletAddress: string;
  walletLabel: string;
  keys: ChainAccountMeta[];
  data: string;
  summary: string;
};

const db = () => createSupabaseAdmin();

function uuid(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new HttpError(422, "ID tidak valid", "VALIDATION");
  }
  return value;
}

async function primaryWallet(userId: string): Promise<string> {
  const { data } = await db().from("wallet_connections")
    .select("wallet_address")
    .eq("user_id", userId)
    .not("verified_at", "is", null)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) throw new HttpError(400, "Hubungkan dan verifikasi wallet Solana terlebih dahulu", "WALLET_REQUIRED");
  return data.wallet_address;
}

export async function verifierWallet(userId: string): Promise<string> {
  return primaryWallet(userId);
}

async function exporterId(userId: string): Promise<string> {
  const { data } = await db().from("exporters").select("id").eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Profil eksportir tidak ditemukan");
  return data.id;
}

async function importerId(userId: string): Promise<string> {
  const { data } = await db().from("importers").select("id").eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Profil importir tidak ditemukan");
  return data.id;
}

async function requireOwnBatch(userId: string, batchId: string) {
  const exp = await exporterId(userId);
  const { data } = await db().from("batches").select("id,code,status,version,product_form,total_weight_kg")
    .eq("id", uuid(batchId)).eq("exporter_id", exp).maybeSingle();
  if (!data) throw new HttpError(404, "Batch tidak ditemukan");
  return data;
}

async function requireOwnOrder(userId: string, orderId: string) {
  const imp = await importerId(userId);
  const { data } = await db().from("orders").select("id,code,destination_country,importer_id,exporter_id")
    .eq("id", uuid(orderId)).eq("importer_id", imp).maybeSingle();
  if (!data) throw new HttpError(404, "Order tidak ditemukan");
  return data;
}

async function requireOwnShipment(userId: string, shipmentId: string) {
  const exp = await exporterId(userId);
  const { data } = await db().from("shipments")
    .select("id,code,order_id,container_number,seal_number,departure_port,destination_port,status")
    .eq("id", uuid(shipmentId)).eq("exporter_id", exp).maybeSingle();
  if (!data) throw new HttpError(404, "Shipment tidak ditemukan");
  return data;
}

async function requireDocument(user: SessionUser, documentId: string) {
  const { data } = await db().from("documents")
    .select("id,sha256,doc_type,batch_id,owner_id,access")
    .eq("id", uuid(documentId)).maybeSingle();
  if (!data) throw new HttpError(404, "Dokumen tidak ditemukan");
  if (data.owner_id !== user.id && user.role !== "ADMIN") {
    throw new HttpError(403, "Dokumen bukan milik Anda", "FORBIDDEN");
  }
  return data;
}

async function batchCode(batchId: string): Promise<string> {
  const { data } = await db().from("batches").select("code").eq("id", batchId).maybeSingle();
  if (!data) throw new HttpError(404, "Batch tidak ditemukan");
  return data.code;
}

export async function buildIntent(user: SessionUser, input: ChainIntentInput): Promise<ChainIntent> {
  const walletAddress = await primaryWallet(user.id);
  const { instruction: name } = input;
  let args: InstructionArgs = {};
  let payloadHash = "";
  let summary = "";
  let entityType = input.entityType;
  let entityId = input.entityId;

  switch (name) {
    case "register_batch": {
      const batch = await requireOwnBatch(user.id, entityId);
      const { data: catchRow } = await db().from("batch_catches")
        .select("species_name,catch_date,general_origin,fishing_method").eq("batch_id", batch.id).maybeSingle();
      const { data: docs } = await db().from("documents")
        .select("sha256").eq("batch_id", batch.id).eq("verification_status", "VERIFIED").order("sha256");
      const metadataHash = await canonicalHash({
        code: batch.code, version: batch.version, productForm: batch.product_form,
        totalWeightKg: String(batch.total_weight_kg),
        speciesName: catchRow?.species_name ?? null, catchDate: catchRow?.catch_date ?? null,
        generalOrigin: catchRow?.general_origin ?? null,
      });
      const documentHash = await canonicalHash((docs ?? []).map((d) => d.sha256));
      args = { id: batch.code, metadataHash, documentHash };
      payloadHash = metadataHash;
      summary = `Mendaftarkan integritas batch ${batch.code} ke Solana`;
      break;
    }
    case "verify_batch": {
      if (user.role !== "ADMIN") throw new HttpError(403, "Hanya admin yang dapat memverifikasi", "FORBIDDEN");
      const { data: batch } = await db().from("batches").select("id,code").eq("id", uuid(entityId)).maybeSingle();
      if (!batch) throw new HttpError(404, "Batch tidak ditemukan");
      const { data: verification } = await db().from("batch_verifications")
        .select("metadata_hash").eq("batch_id", batch.id).eq("decision", "VERIFIED")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!verification) throw new HttpError(400, "Batch belum memiliki verifikasi platform yang tersimpan", "NO_VERIFICATION");
      args = { id: batch.code, evidenceHash: verification.metadata_hash };
      payloadHash = verification.metadata_hash;
      summary = `Mencatat verifikasi platform batch ${batch.code}`;
      break;
    }
    case "update_batch_status": {
      const batch = await requireOwnBatch(user.id, entityId);
      const status = DB_BATCH_TO_ONCHAIN[batch.status];
      if (status === undefined) throw new HttpError(400, "Status batch tidak dikenal", "BAD_STATUS");
      const noteHash = await canonicalHash({ batchId: batch.code, status, version: batch.version });
      args = { id: batch.code, status, noteHash };
      payloadHash = noteHash;
      summary = `Memperbarui status on-chain batch ${batch.code}`;
      break;
    }
    case "list_batch": {
      const batch = await requireOwnBatch(user.id, entityId);
      const { data: listing } = await db().from("marketplace_listings")
        .select("price_per_kg,currency,min_order_kg").eq("batch_id", batch.id).eq("status", "ACTIVE")
        .order("listed_at", { ascending: false }).limit(1).maybeSingle();
      if (!listing) throw new HttpError(400, "Batch belum memiliki listing aktif", "NO_LISTING");
      const listingHash = await canonicalHash({
        batchId: batch.code, pricePerKg: String(listing.price_per_kg), currency: listing.currency,
        minOrderKg: String(listing.min_order_kg),
      });
      args = { id: batch.code, listingHash };
      payloadHash = listingHash;
      summary = `Mencatat listing batch ${batch.code} (harga hanya sebagai hash)`;
      break;
    }
    case "create_order_reference": {
      const order = await requireOwnOrder(user.id, entityId);
      const { data: item } = await db().from("order_items").select("batch_id,quantity_kg,price_per_kg")
        .eq("order_id", order.id).limit(1).maybeSingle();
      if (!item) throw new HttpError(400, "Order tidak memiliki item", "NO_ORDER_ITEM");
      const code = await batchCode(item.batch_id);
      const referenceHash = await canonicalHash({
        orderId: order.code, batchId: code, destinationCountry: order.destination_country,
        quantityKg: String(item.quantity_kg), pricePerKg: String(item.price_per_kg),
      });
      args = { id: order.code, batchId: code, referenceHash };
      payloadHash = referenceHash;
      summary = `Membuat referensi order ${order.code} tanpa data komersial mentah`;
      break;
    }
    case "create_shipment_reference": {
      const shipment = await requireOwnShipment(user.id, entityId);
      const { data: order } = await db().from("orders").select("code").eq("id", shipment.order_id).maybeSingle();
      if (!order) throw new HttpError(404, "Order tidak ditemukan");
      const { data: items } = await db().from("shipment_items").select("batch_id").eq("shipment_id", shipment.id);
      const batchIds: string[] = [];
      for (const item of items ?? []) {
        const code = await batchCode(item.batch_id);
        if (!batchIds.includes(code)) batchIds.push(code);
      }
      if (batchIds.length === 0) throw new HttpError(400, "Shipment belum memiliki batch", "NO_BATCH");
      const referenceHash = await canonicalHash({
        shipmentId: shipment.code, orderId: order.code, batchIds,
        containerNumber: shipment.container_number ?? null, sealNumber: shipment.seal_number ?? null,
      });
      args = { id: shipment.code, orderId: order.code, referenceHash, batchIds };
      payloadHash = referenceHash;
      summary = `Membuat referensi shipment ${shipment.code}`;
      break;
    }
    case "record_shipment_status": {
      const shipment = await requireOwnShipment(user.id, entityId);
      const status = DB_SHIPMENT_TO_ONCHAIN[shipment.status];
      if (status === undefined) throw new HttpError(400, "Status shipment tidak dikenal", "BAD_STATUS");
      const noteHash = await canonicalHash({ shipmentId: shipment.code, status });
      args = { id: shipment.code, status, noteHash };
      payloadHash = noteHash;
      summary = `Mencatat status shipment ${shipment.code} di blockchain`;
      break;
    }
    case "confirm_delivery": {
      const shipment = await requireOwnShipmentDelivery(user.id, entityId);
      const { data: order } = await db().from("orders").select("code").eq("id", shipment.order_id).maybeSingle();
      if (!order) throw new HttpError(404, "Order tidak ditemukan");
      const { data: confirmation } = await db().from("delivery_confirmations")
        .select("received_weight_kg,outcome").eq("shipment_id", shipment.id).maybeSingle();
      if (!confirmation) throw new HttpError(400, "Konfirmasi penerimaan belum tercatat", "NO_DELIVERY");
      const deliveryHash = await canonicalHash({
        shipmentId: shipment.code, receivedWeightKg: String(confirmation.received_weight_kg), outcome: confirmation.outcome,
      });
      args = { id: shipment.code, orderId: order.code, deliveryHash };
      payloadHash = deliveryHash;
      summary = `Mencatat konfirmasi penerimaan ${shipment.code}`;
      break;
    }
    case "record_document_hash": {
      const document = await requireDocument(user, input.documentId ?? entityId);
      const batchId = document.batch_id ? await batchCode(document.batch_id) : "";
      args = { documentHash: document.sha256, batchId, docType: document.doc_type };
      payloadHash = document.sha256;
      entityType = "document";
      entityId = document.id;
      summary = `Menyimpan hash dokumen ${document.doc_type} di blockchain`;
      break;
    }
    case "initialize":
    case "add_verifier":
    case "remove_verifier":
      throw new HttpError(403, "Instrumen administrasi program dijalankan oleh operator devnet", "FORBIDDEN");
  }

  const built = buildAccounts({ instruction: name, args, signer: walletAddress });
  const data = await encodeInstruction(name, args);

  return {
    entityType, entityId, instruction: name, args,
    programId: chainProgramId(), cluster: chainCluster(), rpcUrl: chainRpcUrl(),
    pda: built.pda, payloadHash, walletAddress, walletLabel: walletAddress,
    keys: built.keys, data, summary,
  };
}

async function requireOwnShipmentDelivery(userId: string, shipmentId: string) {
  const imp = await importerId(userId);
  const { data } = await db().from("shipments")
    .select("id,code,order_id").eq("id", uuid(shipmentId)).eq("importer_id", imp).maybeSingle();
  if (!data) throw new HttpError(404, "Shipment tidak ditemukan");
  return data;
}
