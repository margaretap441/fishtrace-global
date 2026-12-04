import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { likePattern, pageRange } from "@/lib/pagination";
import type { MarketplaceQuery } from "./schemas";

/** Only public-safe fields: no coordinates, tax ids, or documents' files. */
export async function searchListings(q: MarketplaceQuery) {
  const { from, to } = pageRange(q.page, q.pageSize);
  let query = createSupabaseAdmin().from("marketplace_listings")
    .select(`id, price_per_kg, currency, min_order_kg, listed_at,
      batches!inner(id, code, product_form, total_weight_kg, available_kg, status,
        batch_catches!inner(species_name, general_origin, catch_date),
        exporters!inner(company_name))`, { count: "exact" })
    .eq("status", "ACTIVE").eq("batches.status", "LISTED").gt("batches.available_kg", 0);

  if (q.species) query = query.ilike("batches.batch_catches.species_name", likePattern(q.species));
  if (q.origin) query = query.ilike("batches.batch_catches.general_origin", likePattern(q.origin));
  if (q.productForm) query = query.eq("batches.product_form", q.productForm);
  if (q.minPrice) query = query.gte("price_per_kg", q.minPrice);
  if (q.maxPrice) query = query.lte("price_per_kg", q.maxPrice);

  query = q.sort === "price_asc" ? query.order("price_per_kg", { ascending: true })
    : q.sort === "price_desc" ? query.order("price_per_kg", { ascending: false })
    : query.order("listed_at", { ascending: false });

  const { data, count, error } = await query.range(from, to);
  if (error) throw error;
  return { items: data ?? [], page: q.page, pageSize: q.pageSize, total: count ?? 0 };
}

export async function getListingDetail(listingId: string) {
  const db = createSupabaseAdmin();
  const { data: l } = await db.from("marketplace_listings")
    .select("id,batch_id,price_per_kg,currency,min_order_kg,listed_at").eq("id", listingId).eq("status", "ACTIVE").maybeSingle();
  if (!l) throw new HttpError(404, "Produk tidak ditemukan");

  const [batch, catchRow, storage, docs, verification, chain] = await Promise.all([
    db.from("batches").select("code,product_form,total_weight_kg,available_kg,status,metadata_hash,exporters(company_name,verification_status)").eq("id", l.batch_id).single(),
    db.from("batch_catches").select("species_name,scientific_name,catch_date,general_origin,fishery_management_area,fishing_method,fish_count,avg_weight_kg,product_condition,landing_date,landing_port").eq("batch_id", l.batch_id).maybeSingle(),
    db.from("batch_storage_records").select("id,storage_type,storage_method,state,target_celsius,started_at,ended_at,verification_status").eq("batch_id", l.batch_id).eq("verification_status", "VERIFIED"),
    db.from("documents").select("id,doc_type,verification_status,access").eq("batch_id", l.batch_id).eq("verification_status", "VERIFIED"),
    db.from("batch_verifications").select("decision,created_at,metadata_hash,batch_version").eq("batch_id", l.batch_id).eq("decision", "VERIFIED").order("created_at", { ascending: false }).limit(1),
    db.from("blockchain_transactions").select("instruction,signature,status,cluster,block_time").eq("entity_type", "batch").eq("entity_id", l.batch_id).eq("status", "CONFIRMED"),
  ]);

  const recordIds = (storage.data ?? []).map((s) => s.id);
  let temperature: { count: number; minCelsius: number; maxCelsius: number; avgCelsius: number } | null = null;
  if (recordIds.length) {
    const { data: logs } = await db.from("temperature_logs").select("actual_celsius").in("storage_record_id", recordIds);
    const v = (logs ?? []).map((r) => Number(r.actual_celsius));
    if (v.length) temperature = {
      count: v.length, minCelsius: Math.min(...v), maxCelsius: Math.max(...v),
      avgCelsius: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100,
    };
  }
  return {
    listing: l, batch: batch.data, catch: catchRow.data, storage: storage.data ?? [], temperature,
    documents: (docs.data ?? []).map((d) => ({ id: d.id, type: d.doc_type, verified: true })), // list only; files need an order
    platformVerification: verification.data?.[0] ?? null,
    blockchainProof: chain.data ?? [],
    notice: "Verifikasi bersifat verifikasi platform, bukan sertifikasi pemerintah. Blockchain membuktikan integritas catatan, bukan kebenaran data awal.",
  };
}
