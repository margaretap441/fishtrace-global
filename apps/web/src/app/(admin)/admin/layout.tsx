import type { ReactNode } from "react";
import { requireRolePage } from "@/lib/auth/session";
import { Shell } from "@/components/Shell";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requireRolePage("ADMIN");
  return <Shell title="Admin" email={user.email} role={user.role} nav={[{ href: "/admin", label: "Overview" }, { href: "/admin/verification", label: "Verifikasi" }, { href: "/admin/monitoring", label: "Monitoring" }, { href: "/admin/blockchain", label: "Blockchain" }]}>{children}</Shell>;
}
