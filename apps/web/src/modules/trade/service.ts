import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { mapDbError } from "@/lib/db-errors";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { pageRange } from "@/lib/pagination";
import type { SessionUser } from "@/lib/auth/session";
import type { z } from "zod";
import type * as S from "./schemas";

const db = () => createSupabaseAdmin();

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) mapDbError(error);
  return data as T;
}

/** user_id of the exporter/importer on the other side, for notifications. */
async function userOf(table: "exporters" | "importers", id: string): Promise<string | null> {
  const { data } = await db().from(table).select("user_id").eq("id", id).maybeSingle();
  return data?.user_id ?? null;
}

async function partyScope(user: SessionUser): Promise<{ col: "exporter_id" | "importer_id"; id: string } | null> {
  if (user.role === "ADMIN") return null;
  const table = user.role === "EXPORTER" ? "exporters" : "importers";
  const { data } = await db().from(table).select("id").eq("user_id", user.id).maybeSingle();
  if (!data) throw new HttpError(404, "Profil tidak ditemukan");
  return { col: user.role === "EXPORTER" ? "exporter_id" : "importer_id", id: data.id };
}

// ---------- offers ----------
export async function createOffer(user: SessionUser, i: z.infer<typeof S.createOfferSchema>) {
  const id = await rpc<string>("create_offer", {
    p_user: user.id, p_batch: i.batchId, p_qty: i.quantityKg, p_price: i.pricePerKg,
    p_country: i.destinationCountry, p_port: i.destinationPort ?? null, p_note: i.note ?? null,
  });
  const { data: o } = await db().from("offers").select("exporter_id").eq("id", id).single();
  const ex = o && (await userOf("exporters", o.exporter_id));
  if (ex) await notify(ex, "offer_new", "Penawaran baru", undefined, { type: "offer", id });
  await audit({ actorId: user.id, action: "OFFER_CREATED", entityType: "offer", entityId: id, after: i });
  return id;
}

export async function respondOffer(user: SessionUser, offerId: string, i: z.infer<typeof S.respondOfferSchema>) {
  const out = await rpc<{ status: string; order_id?: string; offer_id?: string }>("respond_offer", {
    p_user: user.id, p_offer: offerId, p_action: i.action,
    p_price: i.action === "COUNTER" ? i.pricePerKg ?? null : null,
    p_qty: i.action === "COUNTER" ? i.quantityKg ?? null : null,
    p_note: i.action === "ACCEPT" ? null : i.note ?? null,
  });
  const { data: o } = await db().from("offers").select("exporter_id,importer_id").eq("id", offerId).single();
  if (o) {
    const other = await userOf(user.role === "EXPORTER" ? "importers" : "exporters", user.role === "EXPORTER" ? o.importer_id : o.exporter_id);
    const title = { ACCEPTED: "Penawaran diterima, order dibuat", REJECTED: "Penawaran ditolak", COUNTERED: "Penawaran balik diterima" }[out.status];
    if (other && title) await notify(other, `offer_${out.status.toLowerCase()}`, title, undefined, { type: out.order_id ? "order" : "offer", id: out.order_id ?? out.offer_id ?? offerId });
  }
  await audit({ actorId: user.id, action: `OFFER_${out.status}`, entityType: "offer", entityId: offerId, after: out });
  return out;
}

export async function listOffers(user: SessionUser, page: number, pageSize: number) {
  const scope = await partyScope(user);
  const { from, to } = pageRange(page, pageSize);
  let q = db().from("offers").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (scope) q = q.eq(scope.col, scope.id);
  const { data, count, error } = await q.range(from, to);
  if (error) throw error;
  return { items: data ?? [], page, pageSize, total: count ?? 0 };
}

// ---------- orders & payments ----------
export async function listOrders(user: SessionUser, page: number, pageSize: number) {
  const scope = await partyScope(user);
  const { from, to } = pageRange(page, pageSize);
  let q = db().from("orders").select("*, order_items(*), payments(id,status,amount)", { count: "exact" }).order("order_date", { ascending: false });
  if (scope) q = q.eq(scope.col, scope.id);
  const { data, count, error } = await q.range(from, to);
  if (error) throw error;
  return { items: data ?? [], page, pageSize, total: count ?? 0 };
}

export async function getOrder(user: SessionUser, id: string) {
  const scope = await partyScope(user);
  let q = db().from("orders").select("*, order_items(*, batches(code)), payments(id,amount,currency,method,status,reference,paid_at), shipments(id,code,status)").eq("id", id);
  if (scope) q = q.eq(scope.col, scope.id);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Order tidak ditemukan");
  return data;
}

export async function cancelOrder(user: SessionUser, orderId: string, reason?: string) {
  await rpc("cancel_order", { p_user: user.id, p_order: orderId, p_reason: reason ?? null });
  await audit({ actorId: user.id, action: "ORDER_CANCELLED", entityType: "order", entityId: orderId, after: { reason } });
}

export async function recordPayment(user: SessionUser, orderId: string, i: z.infer<typeof S.paymentSchema>) {
  const id = await rpc<string>("record_payment", {
    p_user: user.id, p_order: orderId, p_amount: i.amount, p_method: i.method, p_ref: i.reference ?? null, p_proof: i.proofDocumentId ?? null,
  });
  const { data: o } = await db().from("orders").select("exporter_id").eq("id", orderId).single();
  const ex = o && (await userOf("exporters", o.exporter_id));
  if (ex) await notify(ex, "payment_recorded", "Pembayaran menunggu konfirmasi", undefined, { type: "order", id: orderId });
  await audit({ actorId: user.id, action: "PAYMENT_RECORDED", entityType: "payment", entityId: id, after: { amount: i.amount, method: i.method } });
  return id;
}

export async function confirmPayment(user: SessionUser, paymentId: string, confirm: boolean) {
  await rpc("confirm_payment", { p_user: user.id, p_payment: paymentId, p_confirm: confirm });
  const { data: p } = await db().from("payments").select("order_id, orders(importer_id)").eq("id", paymentId).single();
  const imp = p && (await userOf("importers", (p as any).orders.importer_id));
  if (imp) await notify(imp, confirm ? "payment_confirmed" : "payment_failed", confirm ? "Pembayaran dikonfirmasi" : "Pembayaran ditolak", undefined, { type: "order", id: (p as any).order_id });
  await audit({ actorId: user.id, action: confirm ? "PAYMENT_CONFIRMED" : "PAYMENT_REJECTED", entityType: "payment", entityId: paymentId });
}

// ---------- shipments ----------
export async function createShipment(user: SessionUser, orderId: string, i: z.infer<typeof S.createShipmentSchema>) {
  const id = await rpc<string>("create_shipment", {
    p_user: user.id, p_order: orderId,
    p_items: i.items.map((x) => ({ order_item_id: x.orderItemId, quantity_kg: x.quantityKg })),
    p_info: {
      container_number: i.containerNumber, seal_number: i.sealNumber, departure_port: i.departurePort, destination_port: i.destinationPort,
      shipping_company: i.shippingCompany, departure_date: i.departureDate, estimated_arrival: i.estimatedArrival, bill_of_lading_number: i.billOfLadingNumber,
    },
  });
  const { data: s } = await db().from("shipments").select("importer_id").eq("id", id).single();
  const imp = s && (await userOf("importers", s.importer_id));
  if (imp) await notify(imp, "shipment_created", "Shipment dibuat", undefined, { type: "shipment", id });
  await audit({ actorId: user.id, action: "SHIPMENT_CREATED", entityType: "shipment", entityId: id, after: { orderId, items: i.items } });
  return id;
}

export async function listShipments(user: SessionUser, page: number, pageSize: number) {
  const scope = await partyScope(user);
  const { from, to } = pageRange(page, pageSize);
  let q = db().from("shipments").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (scope) q = q.eq(scope.col, scope.id);
  const { data, count, error } = await q.range(from, to);
  if (error) throw error;
  return { items: data ?? [], page, pageSize, total: count ?? 0 };
}

export async function getShipment(user: SessionUser, id: string) {
  const scope = await partyScope(user);
  let q = db().from("shipments").select("*, shipment_items(*, batches(code)), shipment_events(status,note,occurred_at), delivery_confirmations(received_weight_kg,outcome,confirmed_at)").eq("id", id);
  if (scope) q = q.eq(scope.col, scope.id);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Shipment tidak ditemukan");
  return data;
}

export async function updateShipmentStatus(user: SessionUser, id: string, i: z.infer<typeof S.shipmentStatusSchema>) {
  await rpc("update_shipment_status", { p_user: user.id, p_shipment: id, p_new: i.status, p_note: i.note ?? null });
  const { data: s } = await db().from("shipments").select("importer_id").eq("id", id).single();
  const imp = s && (await userOf("importers", s.importer_id));
  if (imp) await notify(imp, "shipment_status", `Status shipment: ${i.status}`, i.note, { type: "shipment", id });
  await audit({ actorId: user.id, action: "SHIPMENT_STATUS", entityType: "shipment", entityId: id, after: i });
}

export async function confirmDelivery(user: SessionUser, id: string, i: z.infer<typeof S.deliverySchema>) {
  const status = await rpc<string>("confirm_delivery", {
    p_user: user.id, p_shipment: id, p_received: i.receivedWeightKg, p_outcome: i.outcome, p_notes: i.notes ?? null, p_evidence: i.evidenceDocumentId ?? null,
  });
  const { data: s } = await db().from("shipments").select("exporter_id").eq("id", id).single();
  const ex = s && (await userOf("exporters", s.exporter_id));
  if (ex) await notify(ex, "delivery_confirmed", i.outcome === "ACCEPTED" ? "Barang dikonfirmasi diterima" : "Dispute diajukan", i.notes, { type: "shipment", id });
  await audit({ actorId: user.id, action: "DELIVERY_CONFIRMED", entityType: "shipment", entityId: id, after: i });
  return status;
}

// ---------- disputes ----------
export async function openDispute(user: SessionUser, i: z.infer<typeof S.openDisputeSchema>) {
  const id = await rpc<string>("open_dispute", { p_user: user.id, p_order: i.orderId ?? null, p_shipment: i.shipmentId ?? null, p_reason: i.reason });
  await audit({ actorId: user.id, action: "DISPUTE_OPENED", entityType: "dispute", entityId: id, after: i });
  return id;
}

export async function resolveDispute(user: SessionUser, id: string, i: z.infer<typeof S.resolveDisputeSchema>) {
  await rpc("resolve_dispute", { p_admin: user.id, p_dispute: id, p_status: i.status, p_notes: i.notes ?? null });
  await audit({ actorId: user.id, action: `DISPUTE_${i.status}`, entityType: "dispute", entityId: id, after: i });
}

export async function runMaintenance() {
  const released = await rpc<number>("release_expired_reservations", {});
  const expired = await rpc<number>("expire_offers", {});
  return { releasedOrders: released, expiredOffers: expired };
}
