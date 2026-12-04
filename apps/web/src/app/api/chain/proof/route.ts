import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { documentProof } from "@/modules/chain/service";

export const GET = route(async (req: Request) => {
  await requireUser({ permission: "chain:read" });
  const documentId = new URL(req.url).searchParams.get("documentId") ?? "";
  const data = await documentProof(documentId);
  return NextResponse.json({ data });
});
