import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { paymentSchema } from "@/modules/trade/schemas";
import { recordPayment } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "order:pay" });
  const id = await recordPayment(user, z.uuid().parse((await ctx.params).id), paymentSchema.parse(await req.json()));
  return NextResponse.json({ data: { paymentId: id, status: "PENDING_CONFIRMATION" } }, { status: 201 });
});
