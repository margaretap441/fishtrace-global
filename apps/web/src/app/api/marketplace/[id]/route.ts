import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getListingDetail } from "@/modules/marketplace/service";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser({ permission: "marketplace:browse" });
  return NextResponse.json({ data: await getListingDetail(z.uuid().parse((await ctx.params).id)) });
});
