import { z } from "zod";

export const createOfferSchema = z.object({
  batchId: z.uuid(),
  quantityKg: z.coerce.number().positive().max(1_000_000),
  pricePerKg: z.coerce.number().int().positive().max(100_000_000),
  destinationCountry: z.string().length(2).toUpperCase(),
  destinationPort: z.string().trim().max(120).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const respondOfferSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ACCEPT") }),
  z.object({ action: z.literal("REJECT"), note: z.string().trim().max(1000).optional() }),
  z.object({
    action: z.literal("COUNTER"),
    pricePerKg: z.coerce.number().int().positive().optional(),
    quantityKg: z.coerce.number().positive().optional(),
    note: z.string().trim().max(1000).optional(),
  }).refine((v) => v.pricePerKg || v.quantityKg, { message: "Isi harga atau jumlah baru" }),
]);

export const paymentSchema = z.object({
  amount: z.coerce.number().int().positive(),
  method: z.enum(["BANK_TRANSFER", "SIMULATED"]).default("BANK_TRANSFER"),
  reference: z.string().trim().max(120).optional(),    // transfer reference only; never account numbers
  proofDocumentId: z.uuid().optional(),
});
export const confirmPaymentSchema = z.object({ confirm: z.boolean() });
export const cancelOrderSchema = z.object({ reason: z.string().trim().max(500).optional() });

export const createShipmentSchema = z.object({
  items: z.array(z.object({ orderItemId: z.uuid(), quantityKg: z.coerce.number().positive() })).min(1),
  containerNumber: z.string().trim().max(30).optional(),
  sealNumber: z.string().trim().max(40).optional(),
  departurePort: z.string().trim().max(120).optional(),
  destinationPort: z.string().trim().max(120).optional(),
  shippingCompany: z.string().trim().max(120).optional(),
  departureDate: z.iso.date().optional(),
  estimatedArrival: z.iso.date().optional(),
  billOfLadingNumber: z.string().trim().max(60).optional(),
});

export const SHIPMENT_STATUSES = ["PENDING","AWAITING_DOCUMENTS","EXPORT_READY","CUSTOMS_PROCESSING","SHIPPED","IN_TRANSIT","ARRIVED","CUSTOMS_INSPECTION","CANCELLED"] as const;
export const shipmentStatusSchema = z.object({ status: z.enum(SHIPMENT_STATUSES), note: z.string().trim().max(500).optional() });

export const deliverySchema = z.object({
  receivedWeightKg: z.coerce.number().min(0).max(1_000_000),
  outcome: z.enum(["ACCEPTED", "DISPUTED"]),
  notes: z.string().trim().max(2000).optional(),
  evidenceDocumentId: z.uuid().optional(),
});

export const openDisputeSchema = z.object({
  orderId: z.uuid().optional(),
  shipmentId: z.uuid().optional(),
  reason: z.string().trim().min(5).max(2000),
}).refine((v) => v.orderId || v.shipmentId, { message: "Isi orderId atau shipmentId" });

export const resolveDisputeSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "RESOLVED", "REJECTED"]),
  notes: z.string().trim().max(2000).optional(),
});
