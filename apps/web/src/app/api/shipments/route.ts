import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { pageSchema } from "@/lib/pagination";
import { listShipments } from "@/modules/trade/service";

export const GET = route(async (req: Request) => {
  const user = await requireUser({ permission: "order:view" });
  const p = pageSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json({ data: await listShipments(user, p.page, p.pageSize) });
});
