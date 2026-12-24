# API fase 1 Oikonomos

Panduan lengkap untuk implementasi frontend: **[API-FRONTEND.md](API-FRONTEND.md)**, mencakup endpoint aktif, request, respons, hak akses, validasi, dan contoh React/TypeScript.

Implementasi aktif mencakup autentikasi, akun, keuangan, dan inventaris. Export PDF/Excel dan UI audit belum mempunyai endpoint. API keuangan memakai `/api/laporan` dan `/api/saldo`; `/api/inventaris` sudah merupakan API bisnis dengan pengelolaan barang, kondisi, dan peminjaman.

## Autentikasi dan akun

Semua endpoint memerlukan `Authorization: Bearer <token>`, kecuali `POST /api/auth/login` dan `GET /api/health`. Root `/api` juga dilindungi.

- `POST /api/auth/login`: `{ "username": "...", "password": "..." }`; JWT berlaku 28.800 detik (8 jam).
- `GET /api/auth/me`: profil pengguna aktif tanpa hash password.
- `PATCH /api/auth/password`: `{ "currentPassword": "...", "newPassword": "..." }`.
- `GET /api/users`: daftar akun, hanya admin.
- `GET /api/users/:id`: detail akun berdasarkan ID, hanya admin; akun tidak ditemukan atau soft-deleted menghasilkan 404. Respons tanpa password/hash.
- `POST /api/users`: `{ "username": "...", "password": "...", "nama": "...", "peran": "admin|bendahara|majelis" }`, hanya admin.
- `PATCH /api/users/:id`: perubahan nama, peran, atau status `aktif`, hanya admin.
- `POST /api/users/:id/reset-password`: `{ "password": "..." }`, hanya admin.

Kata sandi minimal 10 karakter; scrypt, salt unik, dan rate limit tetap digunakan. Akun nonaktif ditolak pada permintaan berikutnya, bukan menunggu token habis. Perubahan akun diaudit tanpa kata sandi/hash/token.

## Keuangan

Kontrak body dan hasil rinci: `API-KEUANGAN.md`.

- `GET /api/laporan`
- `POST /api/laporan`
- `GET /api/laporan/:id`
- `POST /api/laporan/:id/transaksi`
- `POST /api/laporan/:id/persembahan`
- `POST /api/laporan/:id/rekonsiliasi`
- `POST /api/laporan/:id/kunci`
- `GET /api/saldo?tanggal=YYYY-MM-DD`
- `GET /api/saldo/awal` (admin): status setup saldo awal.
- `POST /api/saldo/awal` (admin): simpan empat saldo awal terverifikasi sekaligus, satu kali sebelum ada saldo awal atau laporan.

Semua peran dapat membaca. Admin dan bendahara dapat menginput data keuangan. Admin dapat mengunci pada kedua mode persetujuan; bendahara hanya bila mode mati, majelis hanya bila mode aktif. Ketentuan rekonsiliasi dan larangan menyetujui transaksi terakhir sendiri pada mode persetujuan tetap berlaku, termasuk admin. Tidak ada endpoint DELETE transaksi atau pembukaan ulang laporan terkunci.

Nominal respons berupa string desimal rupiah agar BIGINT tidak dibulatkan JavaScript. Klien tidak boleh mengonversi nominal besar ke Number. Tanggal bisnis menggunakan YYYY-MM-DD, bukan timestamp zona waktu.

## Migrasi dan saldo awal

1. Pastikan backup tersedia dan periksa status migrasi instalasi Anda.
2. Jalankan `npm run migrate -- up` menggunakan konfigurasi database deployment. Migrasi baru `1794930000000_integritas-keuangan-dan-audit.sql` menambah audit, rekonsiliasi, atribusi pengguna, koreksi, dan trigger perlindungan laporan terkunci. Migrasi lama tidak diubah oleh implementasi ini.
3. Sebelum laporan pertama, admin memverifikasi saldo asli per 2026-11-08 bersama bendahara, lalu memakai `POST /api/saldo/awal` untuk keempat kas. Nominal wajib string desimal nonnegatif, `dikonfirmasi: true`, dan `catatan` bukti pemeriksaan wajib. Lihat kontrak di `API-KEUANGAN.md`. API menolak penimpaan, termasuk data parsial atau soft-deleted, dan menolak bila sudah ada laporan. Identitas admin serta catatan verifikasi diaudit atomik; tidak ada seed uang rekaan.
4. Laporan pertama 2026-11-15. Saldo awal tidak dapat diubah setelah ada laporan terkunci. Prosedur pengecualian admin tidak dibuka lewat API biasa; koreksi sehari-hari menggunakan transaksi penyesuaian.

Uji otomatis memakai data sintetis hanya di database uji terisolasi. Tidak ada migrasi yang otomatis dijalankan ke database operasional.

## Keputusan sementara yang perlu persetujuan pemilik

- Laporan dibuat pada hari Minggu dan harus berurutan tanpa minggu terlewat.
- `REQUIRE_MAJELIS_APPROVAL=false` sebagai default. Set `true` untuk meminta penguncian oleh majelis atau admin yang bukan penginput transaksi terakhir. Jangan mengganti pengaturan saat proses persetujuan sedang berlangsung.
- Transfer antar-kas belum memiliki endpoint khusus; keputusan boleh/tidaknya transfer masih terbuka dalam BRMS.
- Larangan saldo negatif masih usulan dalam BRMS; lihat perilaku implementasi rinci di kontrak keuangan.
- Duplikasi nama/bulan persembahan memberi peringatan, bukan penolakan, mengikuti usulan BR-P04 yang teksnya terpotong dalam dokumen sumber.
- Mekanisme status penyetoran kas pusat belum ditentukan; gunakan pencatatan masuk/keluar kas pusat, tanpa mengklaim ada workflow setoran terpisah.
- Tenggat penguncian mingguan, akses audit majelis, dan target waktu input masih menunggu keputusan bisnis.

## Verifikasi

- `npm run test`
- `npm run lint`
- `npm run build`
- `OIKONOMOS_TEST_DATABASE_URL=<URL database khusus bernama *_test> npm run test:e2e`

E2E PostgreSQL tidak memakai DATABASE_URL operasional. Schema aplikasi uji terisolasi dibuat/dihapus otomatis. Uji backup membuat dua database sementara; akun pengujian memerlukan izin CREATE DATABASE. Bila OIKONOMOS_TEST_DATABASE_URL tidak diberikan, tes PostgreSQL ditandai skipped, bukan dianggap telah memverifikasi database.

Petunjuk backup dan uji restore: `OPERASIONAL.md`.

## Metadata dan retensi

Seluruh tabel bisnis memiliki `updated_at/by`, `modified_at/by`, `deleted_at/by`, dan `is_deleted`. Metadata diisi otomatis oleh database menggunakan pelaku dari transaksi terautentikasi. Record soft-delete tetap tersimpan tetapi tidak dimunculkan dalam pembacaan normal. Inventaris menyediakan DELETE untuk soft-delete barang serta POST pemulihan; kontraknya ada di [API-FRONTEND.md](API-FRONTEND.md#8-inventaris). Laporan terkunci tetap permanen; audit log bersifat append-only. Aturan dan prosedur lengkap: `RETENSI-DATA.md`.
