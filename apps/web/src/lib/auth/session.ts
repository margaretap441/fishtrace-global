import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HOME_BY_ROLE, can, type Permission, type Role } from "@/lib/rbac";
import { forbidden, unauthorized } from "@/lib/http";

export type SessionUser = {
  id: string;
  email: string;
  role: Role;
  accountStatus: "PENDING" | "ACTIVE" | "SUSPENDED";
};

/**
 * Identity comes from the verified Supabase JWT (getUser validates it with the Auth server).
 * Role and status are read from our own `users` table, never from anything the browser sends.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  const { data: row } = await createSupabaseAdmin()
    .from("users")
    .select("id,email,role,account_status")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!row) return null;

  return { id: row.id, email: row.email, role: row.role, accountStatus: row.account_status };
}

/** For route handlers: returns the user or throws 401/403. */
export async function requireUser(opts: { permission?: Permission; allowPending?: boolean } = {}) {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  if (user.accountStatus === "SUSPENDED") throw forbidden();
  if (user.accountStatus === "PENDING" && !opts.allowPending) throw forbidden();
  if (opts.permission && !can(user.role, opts.permission)) throw forbidden();
  return user;
}

/** For pages/layouts: redirects instead of throwing. */
export async function requireRolePage(role: Role) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== role) redirect(HOME_BY_ROLE[user.role]);
  return user;
}
