import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { HttpError, route } from "@/lib/http";
import { runMaintenance } from "@/modules/trade/service";

/** Scheduled job: releases expired stock reservations and expires stale offers. */
export const POST = route(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, "CRON_SECRET belum diatur", "NOT_CONFIGURED");
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, "Tidak berwenang", "UNAUTHORIZED");
  return NextResponse.json({ data: await runMaintenance() });
});
