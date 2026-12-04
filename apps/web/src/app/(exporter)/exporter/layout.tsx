import type { ReactNode } from "react";
import { requireRolePage } from "@/lib/auth/session";
import { Shell } from "@/components/Shell";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requireRolePage("EXPORTER");
  return <Shell title="Eksportir" email={user.email} role={user.role} nav={[{ href: "/exporter", label: "Overview" }, { href: "/exporter/vessels", label: "Kapal" }, { href: "/exporter/batches", label: "Batch" }, { href: "/exporter/documents", label: "Dokumen" }, { href: "/exporter/orders", label: "Pesanan masuk" }, { href: "/exporter/shipments", label: "Pengiriman" }, { href: "/exporter/wallet", label: "Wallet" }, { href: "/exporter/blockchain", label: "Blockchain" }, { href: "/exporter/notifications", label: "Notifikasi" }]}>{children}</Shell>;
}
