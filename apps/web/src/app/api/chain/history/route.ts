import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { chainHistory } from "@/modules/chain/service";

export const GET = route(async (req: Request) => {
  const user = await requireUser({ permission: "chain:read" });
  const url = new URL(req.url);
  const data = await chainHistory(
    user,
    url.searchParams.get("entityType") ?? undefined,
    url.searchParams.get("entityId") ?? undefined,
  );
  return NextResponse.json({ data });
});
