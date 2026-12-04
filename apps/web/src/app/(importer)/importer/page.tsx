import { count } from "@/lib/stats";
import { Stats } from "@/components/Stats";
import { requireRolePage } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export default async function Page() {
  const user = await requireRolePage("IMPORTER");
  const { data: imp } = await createSupabaseAdmin().from("importers").select("id").eq("user_id", user.id).single();
  const mine = (extra: [string, string][] = []): [string, string][] => [["importer_id", imp!.id], ...extra];
  const [products, orders, completed, inTransit] = await Promise.all([
    count("marketplace_listings", [["status", "ACTIVE"]]), count("orders", mine()),
    count("orders", mine([["order_status", "COMPLETED"]])), count("shipments", mine([["status", "IN_TRANSIT"]])),
  ]);
  return (<><h1 className="mb-4 text-xl font-bold">Ringkasan importir</h1>
    <Stats items={[{ label: "Produk tersedia", value: products }, { label: "Total order", value: orders }, { label: "Order selesai", value: completed }, { label: "Shipment di perjalanan", value: inTransit }]} /></>);
}
