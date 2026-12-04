import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createShipmentSchema } from "@/modules/trade/schemas";
import { createShipment } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "shipment:manage" });
  const id = await createShipment(user, z.uuid().parse((await ctx.params).id), createShipmentSchema.parse(await req.json()));
  return NextResponse.json({ data: { shipmentId: id } }, { status: 201 });
});
