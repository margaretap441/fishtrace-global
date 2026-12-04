import { PublicPage } from "@/components/PublicChrome";

export const metadata = { title: "Tentang FishTrace" };

export default function About() {
  return (
    <PublicPage title="Tentang FishTrace">
      <div className="space-y-4 text-ocean-700">
        <p>FishTrace Global adalah platform ketertelusuran produk perikanan dan marketplace ekspor langsung. Nelayan menjual hasil tangkapan sebagai eksportir langsung kepada importir internasional, tanpa pengolah, distributor, atau pedagang perantara sebagai pemilik produk.</p>
        <h2 className="pt-2 text-lg font-semibold text-ocean-900">Yang kami jamin dan yang tidak</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Blockchain Solana membuktikan bahwa sebuah catatan tidak berubah sejak dicatat. Blockchain tidak membuktikan bahwa informasi awalnya benar.</li>
          <li>Verifikasi dilakukan oleh admin platform. Ini bukan sertifikat kesehatan, izin ekspor, atau dokumen resmi otoritas pemerintah.</li>
          <li>Dokumen, foto, dan data pribadi disimpan di luar blockchain. Yang dicatat hanya hash dan status.</li>
          <li>Pembayaran tidak wajib menggunakan kripto.</li>
        </ul>
      </div>
    </PublicPage>
  );
}
