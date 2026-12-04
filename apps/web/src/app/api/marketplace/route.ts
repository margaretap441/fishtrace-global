import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { marketplaceQuerySchema } from "@/modules/marketplace/schemas";
import { searchListings } from "@/modules/marketplace/service";

export const GET = route(async (req: Request) => {
  await requireUser({ permission: "marketplace:browse" });
  const q = marketplaceQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json({ data: await searchListings(q) });
});
