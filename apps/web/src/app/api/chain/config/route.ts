import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getChainConfig } from "@/modules/chain/service";

export const GET = route(async () => NextResponse.json({ data: getChainConfig() }));
