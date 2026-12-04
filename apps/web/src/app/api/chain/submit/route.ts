import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { submitSignedTransaction } from "@/modules/chain/service";
import { CHAIN_INSTRUCTIONS } from "@/modules/chain/encoding";

const body = z.object({
  signature: z.string().min(64).max(90),
  entityType: z.enum(["batch", "order", "shipment", "document"]),
  entityId: z.string().uuid(),
  instruction: z.enum(CHAIN_INSTRUCTIONS),
  documentId: z.string().uuid().optional(),
});

export const POST = route(async (req: Request) => {
  const user = await requireUser({ permission: "chain:write" });
  const input = body.parse(await req.json());
  const result = await submitSignedTransaction(user, input);
  return NextResponse.json({ data: result }, { status: 201 });
});
