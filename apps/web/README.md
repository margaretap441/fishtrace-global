# FishTrace Web (apps/web)

Next.js 16 + TypeScript. Tahap ini: autentikasi, RBAC, wallet linking, rate limit, audit log.

## Menjalankan
1. Jalankan `supabase/migrations/0001` dan `0002` pada project Supabase.
2. `cp .env.example .env.local`, isi URL, anon key, dan service role key.
3. `npm install`, lalu `npm run dev`.
4. Cek: `npm run typecheck`, `npm test`, `npm run build`.

## Endpoint
| Method | Path | Akses |
|---|---|---|
| POST | /api/auth/register | publik (role EXPORTER atau IMPORTER) |
| POST | /api/auth/login | publik |
| POST | /api/auth/logout | login |
| GET | /api/me | login |
| POST | /api/wallet/nonce | login |
| POST | /api/wallet/verify | login |

## Aturan keamanan
- Role dibaca dari tabel `users`, bukan dari input browser. ADMIN tidak bisa dipilih saat registrasi; buat admin manual lewat SQL.
- `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di server (`import "server-only"`).
- Rate limiter in-memory: ganti dengan Upstash Redis saat deploy ke Vercel.
- Guard halaman per role ada di layout `(exporter)`, `(admin)`, `(importer)`; `src/proxy.ts` hanya me-refresh sesi dan mengalihkan pengunjung anonim.

## Membuat admin pertama
Daftar lewat /api/auth/register, lalu di SQL Editor:
`update users set role = 'ADMIN' where email = 'email-anda@contoh.com';`

## Modul eksportir (Fase 4, tahap 1)
| Method | Path | Akses |
|---|---|---|
| GET/POST | /api/vessels | eksportir |
| POST | /api/documents (multipart: file, level, docType, ...) | eksportir/importir |
| GET | /api/documents/:id/url | pemilik, admin, importir dengan order |
| GET/POST | /api/batches | eksportir |
| POST | /api/batches/:id/submit | eksportir |
| POST | /api/batches/:id/storage | eksportir |
| POST | /api/storage/:id/temperature | eksportir |
| POST | /api/batches/:id/listing | eksportir |
| POST | /api/admin/decisions | admin |

Alur: daftar kapal -> buat batch -> unggah dokumen CATCH_EVIDENCE -> catat storage -> ajukan -> admin memutuskan
(batch, dokumen, storage) -> eksportir listing. Jalankan migrasi 0003 setelah 0001 dan 0002.

## Marketplace dan transaksi (Fase 5)
Jalankan migrasi 0004 setelah 0003.

| Method | Path | Akses |
|---|---|---|
| GET | /api/marketplace?species&origin&productForm&minPrice&maxPrice&sort&page | login |
| GET | /api/marketplace/:id | login |
| GET/POST | /api/offers | importir membuat; semua pihak melihat milik sendiri |
| POST | /api/offers/:id/respond (ACCEPT, REJECT, COUNTER) | pihak yang gilirannya |
| GET | /api/orders, /api/orders/:id | pihak order, admin (monitor) |
| POST | /api/orders/:id/cancel | pihak order (hanya order belum dibayar) |
| POST | /api/orders/:id/payments | importir |
| POST | /api/payments/:id/confirm | eksportir |
| POST | /api/orders/:id/shipments | eksportir |
| GET | /api/shipments, /api/shipments/:id | pihak shipment, admin |
| POST | /api/shipments/:id/status | eksportir |
| POST | /api/shipments/:id/delivery | importir |
| POST | /api/disputes | eksportir atau importir |
| POST | /api/disputes/:id/resolve | admin |
| POST | /api/cron/maintenance | Bearer CRON_SECRET |

Jadwalkan /api/cron/maintenance tiap 5-10 menit (Vercel Cron atau pg_cron) untuk melepas reservasi stok
yang kedaluwarsa dan menutup offer yang lewat batas waktu.

## Blockchain Solana dan traceability (Fase 6-7)
Jalankan migrasi `0005_blockchain_traceability.sql` setelah 0004. Tambahkan ke `.env.local`:
`NEXT_PUBLIC_FISHTRACE_PROGRAM_ID`, `NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_CLUSTER`.

| Method | Path | Akses |
|---|---|---|
| GET | /api/chain/config | publik (konfigurasi program/cluster) |
| GET | /api/chain/intent?entityType=batch\|order\|shipment\|document&entityId=...&instruction=... | login, sesuai role |
| POST | /api/chain/submit | login, terverifikasi wallet |
| GET | /api/chain/history | login, riwayat sesuai cakupan |
| GET | /api/chain/proof?documentId=... | login; identitas diambil dari sesi (bukan body), 404 jika tidak ada, 403 jika tidak berizin |
| GET | /api/traceability?code=... | publik, hanya field aman |

Alur: halaman dashboard menyiapkan intent dari data DB yang divalidasi server -> wallet menandatangani
dan mengirim transaksi -> server memverifikasi signature lewat RPC dan menyimpan `blockchain_transactions`
(status CONFIRMED) + audit `CHAIN_TX_RECORDED`. Halaman publik `/trace/{batchCode}` menampilkan QR,
riwayat aman, dan bukti transaksi. Tidak ada data sensitif/file yang dikirim on-chain.

Program Anchor ada di `programs/fishtrace`. Kode belum dapat di-build di lingkungan tanpa Rust/Anchor CLI.
Sebelum pemakaian: `anchor keys sync`, `anchor build`, deploy ke devnet, lalu initialize config dan daftarkan
verifier melalui instruksi supporting dengan authority keypair.
