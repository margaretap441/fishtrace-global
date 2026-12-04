import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { decisionSchema } from "@/modules/verification/schemas";
import { decide } from "@/modules/verification/service";

/** Platform verification only. These decisions are not government certification. */
export const POST = route(async (req: Request) => {
  const admin = await requireUser({ permission: "verification:decide" });
  const input = decisionSchema.parse(await req.json());
  return NextResponse.json({ data: await decide(admin.id, input) });
});
