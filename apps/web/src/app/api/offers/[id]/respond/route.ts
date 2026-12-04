import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { respondOfferSchema } from "@/modules/trade/schemas";
import { respondOffer } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "offer:respond" });
  const id = z.uuid().parse((await ctx.params).id);
  return NextResponse.json({ data: await respondOffer(user, id, respondOfferSchema.parse(await req.json())) });
});
