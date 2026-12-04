import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { deliverySchema } from "@/modules/trade/schemas";
import { confirmDelivery } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "delivery:confirm" });
  const status = await confirmDelivery(user, z.uuid().parse((await ctx.params).id), deliverySchema.parse(await req.json()));
  return NextResponse.json({ data: { status } });
});
