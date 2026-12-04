import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { openDisputeSchema } from "@/modules/trade/schemas";
import { openDispute } from "@/modules/trade/service";

export const POST = route(async (req: Request) => {
  const user = await requireUser({ permission: "dispute:create" });
  const id = await openDispute(user, openDisputeSchema.parse(await req.json()));
  return NextResponse.json({ data: { disputeId: id } }, { status: 201 });
});
