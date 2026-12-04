import { z } from "zod";

export const createBatchSchema = z.object({
  vesselId: z.uuid(),
  productForm: z.enum(["FRESH_WHOLE", "FROZEN_WHOLE"]),
  totalWeightKg: z.coerce.number().positive().max(1_000_000),
  catch: z.object({
    speciesName: z.string().trim().min(2).max(80),
    scientificName: z.string().trim().max(120).optional(),
    catchDate: z.iso.date(),
    catchTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
    catchLat: z.coerce.number().min(-90).max(90).optional(),
    catchLng: z.coerce.number().min(-180).max(180).optional(),
    generalOrigin: z.string().trim().min(2).max(120),
    fisheryManagementArea: z.string().trim().max(60).optional(),
    fishingMethod: z.string().trim().max(80).optional(),
    fishCount: z.coerce.number().int().positive().optional(),
    avgWeightKg: z.coerce.number().positive().optional(),
    productCondition: z.string().trim().max(120).optional(),
    landingDate: z.iso.date().optional(),
    landingPort: z.string().trim().max(120).optional(),
  }),
});

export const storageSchema = z.object({
  storageType: z.string().trim().min(2).max(60),
  containerNumber: z.string().trim().max(30).optional(),
  storageLocation: z.string().trim().max(160).optional(),
  storageMethod: z.string().trim().max(80).optional(),
  state: z.enum(["FRESH", "FROZEN"]),
  targetCelsius: z.coerce.number().min(-80).max(30).optional(),
  sealNumber: z.string().trim().max(40).optional(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().optional(),
});

export const temperatureSchema = z.object({
  recordedAt: z.iso.datetime(),
  actualCelsius: z.coerce.number().min(-90).max(50),
  evidenceDocumentId: z.uuid().optional(),
});

export const listingSchema = z.object({
  pricePerKg: z.coerce.number().int().positive().max(100_000_000),
  currency: z.literal("JPY").default("JPY"),
  minOrderKg: z.coerce.number().positive(),
});
