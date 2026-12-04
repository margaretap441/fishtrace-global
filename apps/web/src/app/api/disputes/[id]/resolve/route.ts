import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { resolveDisputeSchema } from "@/modules/trade/schemas";
import { resolveDispute } from "@/modules/trade/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "dispute:resolve" });
  const body = resolveDisputeSchema.parse(await req.json());
  await resolveDispute(user, z.uuid().parse((await ctx.params).id), body);
  return NextResponse.json({ data: { status: body.status } });
});
