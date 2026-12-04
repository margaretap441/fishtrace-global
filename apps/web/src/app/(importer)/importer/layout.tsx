import type { ReactNode } from "react";
import { requireRolePage } from "@/lib/auth/session";
import { Shell } from "@/components/Shell";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requireRolePage("IMPORTER");
  return <Shell title="Importir" email={user.email} role={user.role} nav={[{ href: "/importer", label: "Overview" }, { href: "/importer/marketplace", label: "Marketplace" }, { href: "/importer/offers", label: "Penawaran" }, { href: "/importer/orders", label: "Pesanan" }, { href: "/importer/shipments", label: "Pengiriman" }, { href: "/importer/wallet", label: "Wallet" }, { href: "/importer/blockchain", label: "Blockchain" }, { href: "/importer/notifications", label: "Notifikasi" }]}>{children}</Shell>;
}
