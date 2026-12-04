import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";

export async function getExporterByUser(userId: string) {
  const { data } = await createSupabaseAdmin().from("exporters").select("id,verification_status").eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Profil eksportir tidak ditemukan", "NO_EXPORTER");
  return data as { id: string; verification_status: string };
}
