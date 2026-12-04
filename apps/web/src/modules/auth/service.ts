import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import type { RegisterInput } from "./schemas";

/**
 * Creates the auth user, then our domain rows. If a domain insert fails the auth user is
 * deleted, so no half-registered accounts are left behind.
 */
export async function registerUser(input: RegisterInput) {
  const admin = createSupabaseAdmin();

  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
  });
  if (authErr || !created.user) {
    const taken = authErr?.message?.toLowerCase().includes("already");
    throw new HttpError(taken ? 409 : 400, taken ? "Email sudah terdaftar" : "Registrasi gagal", "REGISTER_FAILED");
  }
  const userId = created.user.id;

  try {
    const { error: uErr } = await admin.from("users").insert({
      id: userId, email: input.email, role: input.role, account_status: "ACTIVE",
    });
    if (uErr) throw uErr;

    const { error: pErr } = await admin.from("user_profiles").insert({
      user_id: userId, full_name: input.fullName, country_code: input.countryCode,
    });
    if (pErr) throw pErr;

    const { error: rErr } =
      input.role === "EXPORTER"
        ? await admin.from("exporters").insert({ user_id: userId, company_name: input.companyName })
        : await admin.from("importers").insert({
            user_id: userId, company_name: input.companyName, country_code: input.countryCode,
          });
    if (rErr) throw rErr;
  } catch (e) {
    await admin.auth.admin.deleteUser(userId);
    throw e;
  }
  return { id: userId, role: input.role };
}
