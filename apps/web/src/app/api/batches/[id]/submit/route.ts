import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getExporterByUser } from "@/modules/exporters";
import { submitBatch } from "@/modules/batches/service";

export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "batch:create" });
  const exp = await getExporterByUser(user.id);
  await submitBatch(user.id, exp.id, z.uuid().parse((await ctx.params).id));
  return NextResponse.json({ data: { status: "PENDING_VERIFICATION" } });
});
