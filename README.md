# FishTrace Global

Platform traceability seafood berbasis blockchain Solana dan marketplace ekspor langsung (nelayan/eksportir ke importir).

## Status
| Fase | Isi | Status |
|---|---|---|
| 1 | Analisis sistem dan rancangan | selesai (dokumen terpisah) |
| 3 | Database, auth, RBAC, dokumen, audit | selesai |
| 4 | Kapal, batch, storage, verifikasi admin, listing | selesai |
| 5 | Marketplace, offer, order, bayar, shipment, delivery, dispute | selesai |
| 2 | UI/UX: desain dasar, landing, login/register, shell dashboard, overview, marketplace importir | selesai |
| 6 | Smart contract Solana (Anchor), wallet signing, bukti on-chain | kode selesai; perlu build/deploy dengan Anchor CLI |
| 7-8 | QR traceability, pengujian menyeluruh, deployment | QR & halaman trace selesai; pengujian end-to-end dan deployment tertunda |

## Struktur
```
supabase/migrations/   0001 skema, 0002 fungsi stok + RLS, 0003 alur batch, 0004 alur transaksi, 0005 bukti blockchain
supabase/migrations/   0006 perbaikan otorisasi chain_document_proof (menggantikan versi dari 0005)
programs/fishtrace/    Program Anchor Solana (PDA batch/order/shipment/dokumen)
apps/web/              Next.js 16 (API REST, auth, RBAC, wallet, traceability), lihat apps/web/README.md
```

## Mulai cepat
1. Jalankan keenam migrasi berurutan di project Supabase (`supabase db push` atau SQL Editor).
2. `cd apps/web && cp .env.example .env.local`, isi kunci Supabase dan konfigurasi Solana (program ID, RPC, cluster).
3. `npm install && npm run dev`. Cek mutu: `npm run typecheck && npm test && npm run build`.
4. Untuk on-chain: pasang Rust/Anchor/Solana CLI, jalankan `anchor keys sync`, `anchor build`, lalu `anchor deploy --provider.cluster devnet` dengan keypair berdana. Inisialisasi config dan verifier melalui instruksi `initialize` / `add_verifier` sebelum tombol aksi blockchain dipakai.

## Catatan penting
- Blockchain membuktikan integritas dan riwayat pencatatan, bukan kebenaran data awal. Hanya hash/ID/status yang dicatat; tidak ada data sensitif atau file di on-chain.
- Tidak ada token/kripto wajib. Wallet hanya untuk menandatangani bukti kepemilikan dan transaksi pencatatan.
- Verifikasi admin adalah verifikasi platform, bukan sertifikasi pemerintah.
- Mata uang MVP: JPY (bigint, yen penuh). Pembayaran: pencatatan transfer bank atau simulasi.
- Persyaratan dokumen ekspor per negara tujuan tidak ditebak; isi sebagai konfigurasi dari sumber resmi.
