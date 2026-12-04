import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getExporterByUser } from "@/modules/exporters";
import { storageSchema } from "@/modules/batches/schemas";
import { addStorageRecord } from "@/modules/batches/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "storage:manage" });
  const exp = await getExporterByUser(user.id);
  const data = await addStorageRecord(user.id, exp.id, z.uuid().parse((await ctx.params).id), storageSchema.parse(await req.json()));
  return NextResponse.json({ data }, { status: 201 });
});
