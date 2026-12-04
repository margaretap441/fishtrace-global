import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { QUEUE_ENTITIES, pendingQueue } from "@/modules/verification/queue";

export const GET = route(async (req: Request) => {
  await requireUser({ permission: "verification:decide" });
  const entity = z.enum(QUEUE_ENTITIES as [string, ...string[]]).parse(new URL(req.url).searchParams.get("entity"));
  return NextResponse.json({ data: await pendingQueue(entity as (typeof QUEUE_ENTITIES)[number]) });
});
