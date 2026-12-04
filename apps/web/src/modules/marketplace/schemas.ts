import { z } from "zod";
import { pageSchema } from "@/lib/pagination";

export const marketplaceQuerySchema = pageSchema.extend({
  species: z.string().trim().max(80).optional(),
  origin: z.string().trim().max(120).optional(),
  productForm: z.enum(["FRESH_WHOLE", "FROZEN_WHOLE"]).optional(),
  minPrice: z.coerce.number().int().positive().optional(),
  maxPrice: z.coerce.number().int().positive().optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
});
export type MarketplaceQuery = z.infer<typeof marketplaceQuerySchema>;
