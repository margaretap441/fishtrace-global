import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { pageSchema } from "@/lib/pagination";
import { createOfferSchema } from "@/modules/trade/schemas";
import { createOffer, listOffers } from "@/modules/trade/service";

export const GET = route(async (req: Request) => {
  const user = await requireUser({ permission: "order:view" });
  const p = pageSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json({ data: await listOffers(user, p.page, p.pageSize) });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser({ permission: "offer:create" });
  const id = await createOffer(user, createOfferSchema.parse(await req.json()));
  return NextResponse.json({ data: { id } }, { status: 201 });
});
