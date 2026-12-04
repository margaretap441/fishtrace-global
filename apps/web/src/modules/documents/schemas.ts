import { z } from "zod";

export const DOC_LEVELS = ["EXPORTER", "BATCH", "SHIPMENT"] as const;

export const uploadMetaSchema = z.object({
  level: z.enum(DOC_LEVELS),
  docType: z.string().trim().min(2).max(60).regex(/^[A-Z0-9_]+$/, "Gunakan huruf kapital, angka, underscore"),
  batchId: z.uuid().optional(),
  shipmentId: z.uuid().optional(),
  expiryDate: z.iso.date().optional(),
  access: z.enum(["PRIVATE", "ORDER_PARTIES"]).default("PRIVATE"),
}).superRefine((v, ctx) => {
  if (v.level === "BATCH" && !v.batchId) ctx.addIssue({ code: "custom", path: ["batchId"], message: "batchId wajib untuk dokumen batch" });
  if (v.level === "SHIPMENT" && !v.shipmentId) ctx.addIssue({ code: "custom", path: ["shipmentId"], message: "shipmentId wajib untuk dokumen shipment" });
});
export type UploadMeta = z.infer<typeof uploadMetaSchema>;
