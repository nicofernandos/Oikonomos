# CI/CD backend ke Cloudflare Workers

Alur: push/PR ke development, staging, atau main → lint, bundle Worker, unit/HTTP tests, dan integration tests PostgreSQL. Setelah semua pemeriksaan berhasil pada push ke main, GitHub Actions menjalankan Wrangler untuk deploy oikonomos-api. Laptop tidak diperlukan untuk menjalankan build/deploy di GitHub.

Workflow berada di `.github/workflows/cloudflare.yml`. Root Git repository ini adalah folder backend; jangan mengatur working-directory ke backend lagi.

## Konfigurasi satu kali

1. Di Cloudflare, buat API token melalui Account API tokens atau My Profile → API Tokens. Gunakan template **Edit Cloudflare Workers**, lalu batasi ke akun tempat `oikonomos-api` berada. Sesuaikan izin template untuk binding Hyperdrive bila diminta; tidak perlu memberikan Global API Key.
2. Di GitHub repository, buka **Settings → Secrets and variables → Actions → New repository secret**. Tambahkan:

   | Nama | Nilai |
   | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | API token Cloudflare dari langkah 1 |
   | `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare, juga bisa dilihat lewat `npx wrangler whoami` |

   Token ini berbeda dari JWT_SECRET dan access_token login aplikasi. Jangan masukkan nilainya ke file kode atau chat.
3. `JWT_SECRET` tetap disimpan pada Worker di Cloudflare melalui `wrangler secret put JWT_SECRET`. Workflow tidak mengganti atau membuat ulang secret ini. Koneksi PostgreSQL produksi tetap melalui binding HYPERDRIVE yang ID-nya ada di wrangler.jsonc. GitHub tidak memerlukan password database produksi untuk deploy.
4. Commit dan push workflow bersama konfigurasi Workers, source, `src/worker-configuration.d.ts`, `scripts/worker-optional.mjs`, package.json, dan package-lock.json. File deklarasi generated tersebut dibutuhkan untuk compile dari checkout bersih; regenerasi saat konfigurasi binding atau versi Wrangler berubah.
5. Gunakan branch development untuk pengerjaan, staging untuk persiapan, lalu merge ke main untuk deploy produksi. CI pada development/staging tidak mengubah Worker produksi.
6. Buka tab **Actions** di repository untuk melihat hasil. Workflow juga bisa dijalankan melalui **Run workflow** jika sudah ada di default branch; deployment manual tetap hanya berjalan ketika memilih main.

## Pemeriksaan otomatis

- Node.js 24 dan `npm ci` memakai package-lock.json.
- `npm run lint`.
- `npm run deploy:check`: custom build NestJS, lalu bundle Wrangler tanpa upload/deploy.
- `npm test -- --maxWorkers=2`: unit/HTTP tests.
- Job terpisah menjalankan semua e2e tests memakai PostgreSQL 16 sementara pada runner. Nama database berakhiran `_test` sesuai pengaman suite. PostgreSQL client 16 disediakan untuk test backup/restore.
- Hanya job deploy pada main yang menerima Cloudflare credentials. PR tidak menjalankan deployment.
- Deployment diserialkan agar upload tidak berjalan bersamaan. Deployment yang sedang berjalan tidak dibatalkan otomatis.

## File lokal dan secret

`.env`, `.dev.vars`, node_modules, dist, dan output build tidak boleh ikut commit baru. Jika sebelumnya sudah dilacak Git, `.gitignore` saja tidak mengeluarkannya dari index. Keluarkan dari pelacakan dengan `git rm --cached` (tanpa menghapus file lokal). Ini tidak menghapus salinan dari commit lama. Ganti password Neon dan JWT secret yang sudah pernah terunggah; setelah mengganti password Neon, perbarui juga konfigurasi Hyperdrive.

## Mengubah backend

Edit source → commit → push development → periksa Actions → merge ke staging/main sesuai alur kerja. Setelah main lolos CI, deploy berjalan otomatis. Pengujian runtime Workers dan smoke test API publik tetap diperlukan setelah rilis; lolos bundle/test Node tidak membuktikan batas resource Workers selalu terpenuhi.

Migrasi database produksi tidak dijalankan otomatis oleh workflow ini. Bila rilis mengubah skema, jalankan migrasi kompatibel terlebih dahulu melalui proses rilis terpisah, kemudian deploy kode yang membutuhkannya. CI database tidak memakai Neon produksi.

Perintah lokal opsional:

```bash
npm run deploy:check
npm run deploy:worker
```

`npm run deploy` lama tetap menunjuk Nest deployment; gunakan `deploy:worker` untuk Cloudflare.

Referensi: https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/
