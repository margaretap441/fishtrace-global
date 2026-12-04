import { z } from "zod";

export const decisionSchema = z.object({
  entity: z.enum(["exporter", "vessel", "document", "storage", "batch"]),
  id: z.uuid(),
  decision: z.enum(["VERIFIED", "REJECTED", "REVISION_REQUIRED"]),
  notes: z.string().trim().max(2000).optional(),
  reason: z.string().trim().max(2000).optional(),
}).refine((v) => v.decision === "VERIFIED" || !!v.reason, {
  path: ["reason"], message: "Alasan wajib untuk penolakan atau permintaan revisi",
});
export type Decision = z.infer<typeof decisionSchema>;
