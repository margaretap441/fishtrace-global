import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getOrder } from "@/modules/trade/service";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "order:view" });
  return NextResponse.json({ data: await getOrder(user, z.uuid().parse((await ctx.params).id)) });
});
