import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { cancelOrderSchema } from "@/modules/trade/schemas";
import { cancelOrder } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "order:view" });
  const body = cancelOrderSchema.parse(await req.json().catch(() => ({})));
  await cancelOrder(user, z.uuid().parse((await ctx.params).id), body.reason);
  return NextResponse.json({ data: { status: "CANCELLED" } });
});
