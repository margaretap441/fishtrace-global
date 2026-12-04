import { z } from "zod";

export const vesselSchema = z.object({
  name: z.string().trim().min(2).max(120),
  registrationNumber: z.string().trim().min(3).max(60),
  vesselType: z.string().trim().max(60).optional(),
  capacityGt: z.coerce.number().positive().max(100000).optional(),
  fishingGear: z.string().trim().max(120).optional(),
  ownerOperator: z.string().trim().max(160).optional(),
});
