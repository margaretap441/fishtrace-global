import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";

export const GET = route(async () => {
  const user = await requireUser({ allowPending: true });
  return NextResponse.json({ data: user });
});
