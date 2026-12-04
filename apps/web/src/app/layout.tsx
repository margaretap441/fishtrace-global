import type { ReactNode } from "react";
import { WalletProviders } from "@/components/WalletProviders";
import "./globals.css";

export const metadata = { title: "FishTrace Global", description: "Traceability seafood berbasis blockchain dan ekspor langsung" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body><WalletProviders>{children}</WalletProviders></body>
    </html>
  );
}
