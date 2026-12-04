import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { registerSchema } from "@/modules/auth/schemas";
import { registerUser } from "@/modules/auth/service";
import { audit } from "@/lib/audit";

export const POST = route(async (req: Request) => {
  rateLimit(clientKey(req, "register"), 5, 60 * 60 * 1000);
  const input = registerSchema.parse(await req.json());
  const user = await registerUser(input);
  await audit({ actorId: user.id, action: "USER_REGISTERED", entityType: "user", entityId: user.id, after: { role: user.role } });
  return NextResponse.json({ data: { id: user.id, role: user.role } }, { status: 201 });
});
