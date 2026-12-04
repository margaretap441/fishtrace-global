import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getExporterByUser } from "@/modules/exporters";
import { listingSchema } from "@/modules/batches/schemas";
import { publishListing } from "@/modules/batches/service";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser({ permission: "listing:manage" });
  const exp = await getExporterByUser(user.id);
  const id = await publishListing(user.id, exp.id, z.uuid().parse((await ctx.params).id), listingSchema.parse(await req.json()));
  return NextResponse.json({ data: { listingId: id, status: "LISTED" } }, { status: 201 });
});
