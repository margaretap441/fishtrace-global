import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/modules/auth/schemas";
import { createSupabaseServer } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { HOME_BY_ROLE } from "@/lib/rbac";

export const POST = route(async (req: Request) => {
  rateLimit(clientKey(req, "login"), 10, 15 * 60 * 1000);
  const { email, password } = loginSchema.parse(await req.json());

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new HttpError(401, "Email atau password salah", "BAD_CREDENTIALS");

  const user = await getSessionUser();
  if (!user || user.accountStatus === "SUSPENDED") {
    await supabase.auth.signOut();
    throw new HttpError(403, "Akun tidak aktif", "ACCOUNT_INACTIVE");
  }
  return NextResponse.json({ data: { role: user.role, redirectTo: HOME_BY_ROLE[user.role] } });
});
