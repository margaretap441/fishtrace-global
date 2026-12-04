import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { buildIntent } from "@/modules/chain/payload";
import { CHAIN_INSTRUCTIONS } from "@/modules/chain/encoding";

const query = z.object({
  entityType: z.enum(["batch", "order", "shipment", "document"]),
  entityId: z.string().min(1),
  instruction: z.enum(CHAIN_INSTRUCTIONS),
  documentId: z.string().optional(),
});

export const GET = route(async (req: Request) => {
  const user = await requireUser({ permission: "chain:write" });
  const url = new URL(req.url);
  const input = query.parse({
    entityType: url.searchParams.get("entityType"),
    entityId: url.searchParams.get("entityId"),
    instruction: url.searchParams.get("instruction"),
    documentId: url.searchParams.get("documentId") ?? undefined,
  });
  const intent = await buildIntent(user, input);
  return NextResponse.json({ data: intent });
});
