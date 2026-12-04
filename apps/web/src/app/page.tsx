import Link from "next/link";

const steps = [
  ["Tangkap dan catat", "Nelayan mendaftarkan kapal, batch, dan bukti tangkapan beserta riwayat penyimpanan dingin."],
  ["Verifikasi platform", "Admin memeriksa data dan dokumen. Setiap keputusan tercatat dan tidak bisa diubah diam-diam."],
  ["Jual langsung", "Batch terverifikasi tampil di marketplace. Importir menawar dan memesan tanpa perantara."],
  ["Lacak sampai tiba", "Status pengiriman, konfirmasi penerimaan, dan bukti integritas data dapat dipantau semua pihak."],
];

export default function Home() {
  return (
    <>
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-lg font-bold">Fish<span className="text-teal-accent">Trace</span> Global</span>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/about" className="hover:underline">Tentang</Link>
          <Link href="/how-it-works" className="hover:underline">Cara kerja</Link>
          <Link href="/marketplace-preview" className="hover:underline">Marketplace</Link>
          <Link href="/login" className="hover:underline">Masuk</Link>
          <Link href="/register" className="rounded-lg bg-ocean-600 px-4 py-2 font-semibold text-white hover:bg-ocean-700">Daftar</Link>
        </nav>
      </header>
      <section className="bg-gradient-to-b from-ocean-50 to-white px-6 py-20 text-center">
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight md:text-5xl">Tuna dari nelayan, langsung ke importir. Asal-usulnya bisa ditelusuri.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-ocean-700">FishTrace menghubungkan nelayan eksportir dengan importir internasional dan mencatat bukti integritas data rantai pasok.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/register" className="rounded-lg bg-ocean-600 px-6 py-3 font-semibold text-white hover:bg-ocean-700">Mulai sebagai eksportir</Link>
          <Link href="/register" className="rounded-lg border border-ocean-600 px-6 py-3 font-semibold text-ocean-700 hover:bg-ocean-50">Saya importir</Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-6 py-14 md:grid-cols-4" aria-label="Cara kerja">
        {steps.map(([t, d], i) => (
          <div key={t} className="rounded-xl border border-ocean-100 p-5">
            <span className="text-sm font-bold text-teal-accent">0{i + 1}</span>
            <h2 className="mt-1 font-semibold">{t}</h2>
            <p className="mt-2 text-sm text-ocean-700">{d}</p>
          </div>
        ))}
      </section>
      <footer className="border-t border-ocean-100 px-6 py-6 text-center text-xs text-ocean-700">
        Verifikasi FishTrace adalah verifikasi platform, bukan sertifikasi pemerintah. Blockchain membuktikan integritas catatan, bukan kebenaran data awal.
      </footer>
    </>
  );
}
