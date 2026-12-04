import { count } from "@/lib/stats";
import { Stats } from "@/components/Stats";
import { requireRolePage } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export default async function Page() {
  const user = await requireRolePage("EXPORTER");
  const { data: exp } = await createSupabaseAdmin().from("exporters").select("id").eq("user_id", user.id).single();
  const mine = (extra: [string, string][] = []): [string, string][] => [["exporter_id", exp!.id], ...extra];
  const [total, verified, listed, orders] = await Promise.all([
    count("batches", mine()), count("batches", mine([["status", "VERIFIED"]])),
    count("batches", mine([["status", "LISTED"]])), count("orders", mine()),
  ]);
  return (<><h1 className="mb-4 text-xl font-bold">Ringkasan eksportir</h1>
    <Stats items={[{ label: "Total batch", value: total }, { label: "Batch terverifikasi", value: verified }, { label: "Sedang dijual", value: listed }, { label: "Total order", value: orders }]} /></>);
}
