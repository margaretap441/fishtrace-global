import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { shipmentStatusSchema } from "@/modules/trade/schemas";
import { updateShipmentStatus } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "shipment:manage" });
  const body = shipmentStatusSchema.parse(await req.json());
  await updateShipmentStatus(user, z.uuid().parse((await ctx.params).id), body);
  return NextResponse.json({ data: { status: body.status } });
});
