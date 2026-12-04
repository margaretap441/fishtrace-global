import Link from "next/link";
import { PublicPage } from "@/components/PublicChrome";
import { Card } from "@/components/ui";
import { searchListings } from "@/modules/marketplace/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketplace FishTrace" };

const FORM = { FRESH_WHOLE: "Segar utuh", FROZEN_WHOLE: "Beku utuh" } as Record<string, string>;

/** Public preview: no prices and no exporter names. Commercial details need an account. */
export default async function Preview() {
  const { items } = await searchListings({ page: 1, pageSize: 6, sort: "newest" }).catch(() => ({ items: [] as any[] }));
  return (
    <PublicPage title="Produk di marketplace">
      <div className="grid gap-4 sm:grid-cols-2">
        {items.length === 0 && <p className="text-sm text-ocean-600">Belum ada produk yang tayang.</p>}
        {items.map((i: any) => (
          <Card key={i.id}>
            <h2 className="font-semibold">{i.batches.batch_catches.species_name}</h2>
            <p className="text-sm text-ocean-700">{FORM[i.batches.product_form]} · {i.batches.batch_catches.general_origin}</p>
            <p className="mt-1 text-sm">Tersedia {i.batches.available_kg} kg</p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-ocean-700">Harga, profil eksportir, dan dokumen tersedia setelah <Link href="/register" className="font-medium text-ocean-600 underline">mendaftar sebagai importir</Link>.</p>
    </PublicPage>
  );
}
