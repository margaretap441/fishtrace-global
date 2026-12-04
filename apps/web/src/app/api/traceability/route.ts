import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { publicTraceability } from "@/modules/chain/service";

export const GET = route(async (req: Request) => {
  const code = new URL(req.url).searchParams.get("code") ?? "";
  if (!/^FT-\d{4}-\d{4}$/i.test(code)) return NextResponse.json({ error: { code: "VALIDATION", message: "Batch ID tidak valid" } }, { status: 422 });
  const data = await publicTraceability(code);
  return NextResponse.json({ data });
});
