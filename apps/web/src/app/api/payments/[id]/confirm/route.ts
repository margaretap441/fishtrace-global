import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { confirmPaymentSchema } from "@/modules/trade/schemas";
import { confirmPayment } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "payment:confirm" });
  const { confirm } = confirmPaymentSchema.parse(await req.json());
  await confirmPayment(user, z.uuid().parse((await ctx.params).id), confirm);
  return NextResponse.json({ data: { status: confirm ? "PAID" : "FAILED" } });
});
