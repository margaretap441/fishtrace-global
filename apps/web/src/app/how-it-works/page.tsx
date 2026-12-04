import { PublicPage } from "@/components/PublicChrome";

export const metadata = { title: "Cara kerja FishTrace" };

const steps = [
  ["Registrasi dan verifikasi eksportir", "Nelayan mendaftar, mengunggah dokumen usaha sekali, dan menghubungkan wallet Solana. Admin memeriksa identitas dan legalitas."],
  ["Kapal dan batch tangkapan", "Kapal diverifikasi. Setiap tangkapan menjadi batch dengan ID unik, foto, bukti timbang, dan catatan penyimpanan dingin."],
  ["Verifikasi batch", "Admin memeriksa data dan bukti. Setiap keputusan mencatat admin, waktu, catatan, dan alasan, dan tidak dapat diubah diam-diam."],
  ["Tayang di marketplace", "Batch yang memenuhi syarat ditayangkan dengan harga per kilogram dan jumlah minimum pembelian."],
  ["Penawaran dan order", "Importir menawar, eksportir menerima, menolak, atau menawar balik. Saat disepakati, stok direservasi sehingga tidak terjual ganda."],
  ["Pembayaran dan pengiriman", "Pembayaran dicatat sebagai transfer bank. Eksportir menyiapkan dokumen ekspor sesuai komoditas dan negara tujuan, lalu mengirim."],
  ["Penerimaan", "Importir memeriksa berat dan kondisi barang, lalu mengonfirmasi penerimaan atau mengajukan dispute."],
];

export default function HowItWorks() {
  return (
    <PublicPage title="Cara kerja">
      <ol className="space-y-5">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-accent/15 text-sm font-bold text-teal-800">{i + 1}</span>
            <div><h2 className="font-semibold">{t}</h2><p className="text-sm text-ocean-700">{d}</p></div></li>
        ))}
      </ol>
    </PublicPage>
  );
}
