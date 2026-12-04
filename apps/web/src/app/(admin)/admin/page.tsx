import { count } from "@/lib/stats";
import { Stats } from "@/components/Stats";

export default async function Page() {
  const [users, exporters, pending, listed, shipments, disputes] = await Promise.all([
    count("users"), count("exporters", [["verification_status", "VERIFIED"]]), count("batches", [["status", "PENDING_VERIFICATION"]]),
    count("batches", [["status", "LISTED"]]), count("shipments"), count("disputes", [["status", "OPEN"]]),
  ]);
  return (<><h1 className="mb-4 text-xl font-bold">Ringkasan platform</h1>
    <Stats items={[{ label: "Total pengguna", value: users }, { label: "Eksportir terverifikasi", value: exporters }, { label: "Batch menunggu verifikasi", value: pending }, { label: "Listing aktif", value: listed }, { label: "Total shipment", value: shipments }, { label: "Dispute terbuka", value: disputes }]} /></>);
}
