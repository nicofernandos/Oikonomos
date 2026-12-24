# API Oikonomos — Panduan Integrasi Frontend

Diperbarui: **21 Desember 2026**. Kontrak ini disusun dari controller, DTO,
service, repository, dan pengujian pada checkout backend saat dokumen dibuat.
Daftar mencakup endpoint aktif. Contoh akun, ID, nominal, dan waktu di
dokumen ini merupakan data ilustrasi, bukan data operasional.

## Daftar isi

1. [Alamat API dan konfigurasi frontend](#1-alamat-api-dan-konfigurasi-frontend)
2. [Autentikasi, hak akses, dan format data](#2-autentikasi-hak-akses-dan-format-data)
3. [Daftar seluruh endpoint](#3-daftar-seluruh-endpoint)
4. [Tipe respons TypeScript](#4-tipe-respons-typescript)
5. [Kesehatan aplikasi](#5-kesehatan-aplikasi)
6. [Login dan akun pengguna](#6-login-dan-akun-pengguna)
7. [Keuangan](#7-keuangan)
8. [Inventaris](#8-inventaris)
9. [Penanganan error](#9-penanganan-error)
10. [Contoh integrasi React](#10-contoh-integrasi-react)
11. [Pemetaan halaman frontend](#11-pemetaan-halaman-frontend)
12. [Fitur yang belum mempunyai endpoint](#12-fitur-yang-belum-mempunyai-endpoint)
13. [Sumber kontrak](#13-sumber-kontrak)

## 1. Alamat API dan konfigurasi frontend

Semua endpoint memakai prefix **`/api`**.

| Lingkungan | Origin backend | Contoh endpoint |
| --- | --- | --- |
| NestJS lokal, port default | `http://localhost:3000` | `http://localhost:3000/api/health` |
| Wrangler dev, port default | `http://localhost:8787` | `http://localhost:8787/api/health` |
| Custom domain yang digunakan proyek | `https://api-oikonomos.nicode.my.id` | `https://api-oikonomos.nicode.my.id/api/health` |

Alamat deployment adalah konfigurasi tujuan; dokumen ini tidak memverifikasi
ketersediaan host produksi. Port lokal dapat berbeda sesuai cara server dijalankan.

Untuk helper pada bagian 10, `VITE_API_ORIGIN` berisi **origin tanpa `/api`**:

```dotenv
VITE_API_ORIGIN=https://api-oikonomos.nicode.my.id
```

Pada pengembangan dengan proxy Vite `/api`, gunakan origin kosong:

```dotenv
VITE_API_ORIGIN=
```

Request browser `/api/...` kemudian diteruskan oleh proxy Vite. Target proxy
frontend yang diperiksa saat penulisan dokumen adalah custom domain di atas.
Restart Vite setelah mengubah env. Pada build produksi, nilai `VITE_*`
dimasukkan ketika build frontend dibuat. Jangan memasukkan `DATABASE_URL`,
`JWT_SECRET`, atau kunci backend ke dalam env frontend.

### CORS yang tersedia

Entry point Worker saat ini mengizinkan origin berikut:

- `https://oikonomos-frontend.pages.dev`
- `https://oikonomos.nicode.my.id`

`http://localhost:5173` dan domain preview Pages lainnya belum ada dalam daftar
tersebut. Untuk pengembangan lokal, proxy Vite membantu browser menggunakan
request dengan origin yang sama. `src/main.ts` untuk NestJS lokal belum memanggil
`enableCors()`. Penambahan origin deployment dilakukan pada konfigurasi backend.

## 2. Autentikasi, hak akses, dan format data

### Header

Request JSON dengan body:

```http
Content-Type: application/json
Accept: application/json
```

Endpoint terproteksi juga membutuhkan:

```http
Authorization: Bearer <access_token_dari_login>
```

`POST /api/auth/login` dan `GET /api/health` bersifat publik. Semua endpoint lain,
termasuk `GET /api`, membutuhkan token dan akun yang masih aktif.

Pada kolom Bearer Token di API client, masukkan nilai token saja jika client
tersebut sudah menambahkan awalan `Bearer` secara otomatis.

### Sesi login

- Login mengembalikan `access_token`, `token_type`, `expires_in`, dan `user`.
- Masa berlaku access token pada kode saat ini: **28.800 detik / 8 jam**.
- Akun nonaktif atau soft-deleted ditolak pada request berikutnya.
- Perubahan peran dibaca kembali dari database pada request berikutnya.
- Login ulang menerbitkan token baru, tanpa membatalkan token lama secara otomatis.
- Penggantian/reset password saat ini tidak membatalkan JWT yang sudah terbit.
- Belum ada endpoint logout, refresh token, atau cookie sesi persisten.
- Logout frontend menghapus sesi aplikasi dari memori; token yang telah diterbitkan
  tetap mengikuti masa berlakunya dan pemeriksaan status akun.

### Matriks peran

`Semua akun` berarti `admin`, `bendahara`, dan `majelis` yang aktif.

| Operasi | Admin | Bendahara | Majelis |
| --- | --- | --- | --- |
| Melihat profil sendiri / mengganti password sendiri | Ya | Ya | Ya |
| Mengelola akun pengguna | Ya | Tidak | Tidak |
| Membaca laporan dan saldo | Ya | Ya | Ya |
| Membuat laporan, transaksi, persembahan, rekonsiliasi | Ya | Ya | Tidak |
| Mengunci laporan, mode persetujuan mati | Ya | Ya | Tidak |
| Mengunci laporan, mode persetujuan aktif | Ya | Tidak | Ya |
| Membaca status / menyiapkan saldo awal | Ya | Tidak | Tidak |
| Membaca inventaris, kondisi, dan peminjaman | Ya | Ya | Ya |
| Membuat/mengubah/menghapus/memulihkan inventaris dan peminjaman | Ya | Tidak | Tidak |

Admin dapat menggunakan seluruh fitur yang tersedia, termasuk penulisan keuangan
dan setup saldo awal. Proteksi laporan terkunci, rekonsiliasi, dan pemisahan
penginput/penyetuju saat mode persetujuan aktif tetap berlaku. Backend tetap
memeriksa hak akses meskipun frontend sudah menyembunyikan tombol berdasarkan peran.

### Konvensi data

| Data | Format |
| --- | --- |
| ID akun dan laporan dalam respons | JSON `number`, integer positif maksimum `2147483647` |
| ID barang, transaksi, persembahan, rekonsiliasi, riwayat, pinjaman | JSON `string` desimal positif; simpan sebagai string di frontend |
| `transaksi_id`, `barang_id`, `koreksi_dari` | String ID atau `null` sesuai field |
| Tanggal bisnis | String `YYYY-MM-DD`, misalnya `2026-11-15` |
| Bulan persembahan | Tanggal hari pertama bulan, misalnya `2026-11-01` |
| Waktu pencatatan | String timestamp ISO 8601, misalnya `2026-11-15T03:00:00.000Z` |
| Nominal/total/saldo respons | String desimal rupiah bulat; saldo/selisih dapat negatif |
| Boolean | JSON `true` atau `false`, bukan string `"true"` / `"false"` |
| Daftar | Array langsung, misalnya `[]`; belum memakai pembungkus `data` atau pagination |

Gunakan ID kanonik pada URL: angka desimal positif tanpa nol di depan,
misalnya `/users/1`, bukan `/users/01`. ID inventaris maksimum
`9223372036854775807` dan tetap dikirim sebagai string, termasuk dalam body
`transaksi_id`.

**Nominal masukan keuangan:** string desimal direkomendasikan, misalnya `"25000"`.
JSON number juga diterima jika `Number.isSafeInteger()` bernilai true. Batas nilai
masukan adalah `9223372036854775807`. Nominal transaksi/persembahan harus lebih
besar dari nol; `saldo_fisik` boleh `"0"`. Kirim digit tanpa pemisah ribuan,
pecahan, simbol mata uang, tanda plus, atau nol di depan.

Jangan mengubah ID BIGINT dan nominal respons menjadi `Number`, karena nilainya
dapat melebihi rentang integer aman JavaScript. Gunakan `BigInt` untuk perhitungan
rupiah bulat; ubah kembali menjadi string sebelum `JSON.stringify()`.

Input HTML bertipe `date` sudah menghasilkan `YYYY-MM-DD`. Input bertipe `month`
menghasilkan `YYYY-MM`; tambahkan `-01` untuk field `bulan` persembahan.

### Validasi body

- Auth/pengguna memakai DTO dan `ValidationPipe({ whitelist: true, transform: true })`.
  Properti tambahan yang tidak terdaftar dibuang. PATCH yang tidak menghasilkan
  perubahan field yang diizinkan tetap ditolak.
- Keuangan/inventaris memakai parser body dengan daftar field yang diizinkan.
  Properti tambahan ditolak dengan `400`.
- Identitas pelaku dan metadata diisi backend. Jangan mengirim `dibuat_oleh`,
  `updated_by`, `is_deleted`, atau saldo hasil perhitungan sistem.

## 3. Daftar seluruh endpoint

| No. | Method | Path | Akses | Status sukses |
| --- | --- | --- | --- | --- |
| 1 | GET | `/api/health` | Publik | 200 |
| 2 | GET | `/api` | Semua akun | 200, teks |
| 3 | POST | `/api/auth/login` | Publik | 200 |
| 4 | GET | `/api/auth/me` | Semua akun | 200 |
| 5 | PATCH | `/api/auth/password` | Semua akun | 200 |
| 6 | GET | `/api/users` | Admin | 200 |
| 7 | GET | `/api/users/:id` | Admin | 200 |
| 8 | POST | `/api/users` | Admin | 201 |
| 9 | POST | `/api/auth/users` | Admin; alias pembuatan akun | 201 |
| 10 | PATCH | `/api/users/:id` | Admin | 200 |
| 11 | POST | `/api/users/:id/reset-password` | Admin | 200 |
| 12 | GET | `/api/laporan` | Semua akun | 200 |
| 13 | POST | `/api/laporan` | Admin atau bendahara | 201 |
| 14 | GET | `/api/laporan/:id` | Semua akun | 200 |
| 15 | POST | `/api/laporan/:id/transaksi` | Admin atau bendahara | 201 |
| 16 | POST | `/api/laporan/:id/persembahan` | Admin atau bendahara | 201 |
| 17 | POST | `/api/laporan/:id/rekonsiliasi` | Admin atau bendahara | 201 |
| 18 | POST | `/api/laporan/:id/kunci` | Admin; bendahara atau majelis sesuai mode backend | 201 |
| 19 | GET | `/api/saldo` | Semua akun | 200 |
| 20 | GET | `/api/inventaris` | Semua akun | 200 |
| 21 | POST | `/api/inventaris` | Admin | 201 |
| 22 | GET | `/api/inventaris/:id` | Semua akun | 200 |
| 23 | PATCH | `/api/inventaris/:id` | Admin | 200 |
| 24 | DELETE | `/api/inventaris/:id` | Admin | 200, objek barang |
| 25 | POST | `/api/inventaris/:id/pulihkan` | Admin | 201 |
| 26 | GET | `/api/inventaris/:id/riwayat-kondisi` | Semua akun | 200 |
| 27 | POST | `/api/inventaris/:id/kondisi` | Admin | 201 |
| 28 | GET | `/api/inventaris/:id/peminjaman` | Semua akun | 200 |
| 29 | POST | `/api/inventaris/:id/peminjaman` | Admin | 201 |
| 30 | POST | `/api/inventaris/:id/peminjaman/:loanId/kembali` | Admin | 201 |
| 31 | GET | `/api/saldo/awal` | Admin | 200 |
| 32 | POST | `/api/saldo/awal` | Admin | 201 |

`id` pada path mengikuti resource: ID akun/laporan merupakan integer 32-bit,
sedangkan ID inventaris dan `loanId` berupa string BIGINT.

## 4. Tipe respons TypeScript

Tipe berikut dapat ditempatkan di `src/types/api.ts` pada frontend. Tipe ini
mendokumentasikan data JSON; timestamp di browser berupa string, bukan `Date`.
Validasi input tetap dijalankan backend.

```ts
export type PeranUser = 'admin' | 'bendahara' | 'majelis';
export type Kas = 'gereja' | 'pusat' | 'diakonia' | 'pembangunan';
export type Kondisi = 'baik' | 'rusak' | 'hilang';
export type Uang = string;

export interface User {
  id: number;
  username: string;
  nama: string;
  peran: PeranUser;
  aktif: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  user: User;
}

export interface HealthResponse {
  status: 'ok';
  databaseTime: string;
}

export interface Laporan {
  id: number;
  tanggal: string;
  terkunci: boolean;
  dibuat_oleh: number | null;
  dibuat_pada: string;
  dikunci_oleh: number | null;
  dikunci_pada: string | null;
  disetujui_oleh: number | null;
  disetujui_pada: string | null;
}

export interface Transaksi {
  id: string;
  laporan_id: number;
  kas: Kas;
  jenis: 'masuk' | 'keluar';
  uraian: string;
  nominal: Uang;
  tanggal: string;
  koreksi_dari: string | null;
  dibuat_oleh: number | null;
  dibuat_pada: string;
}

export interface Persembahan {
  id: string;
  laporan_id: number;
  transaksi_id: string;
  nama: string;
  bulan: string;
  nominal: Uang;
}

export interface Rekonsiliasi {
  id: string;
  laporan_id: number;
  kas: Kas;
  saldo_sistem: Uang;
  saldo_fisik: Uang;
  selisih: Uang;
  dicek_oleh: number;
  waktu: string;
}

export interface RingkasanKas {
  saldo_lalu: Uang;
  penerimaan: Transaksi[];
  total_penerimaan: Uang;
  pengeluaran: Transaksi[];
  total_pengeluaran: Uang;
  saldo_akhir: Uang;
}

export interface DetailLaporan {
  laporan: Laporan;
  kas: Record<Kas, RingkasanKas>;
  persembahan_bulanan: Persembahan[];
  total_persembahan: Uang;
  total_saldo_lalu: Uang;
  total_saldo_akhir: Uang;
  rekonsiliasi: Rekonsiliasi[];
}

export interface TambahPersembahanResponse {
  persembahan: Persembahan;
  transaksi: Transaksi;
  peringatan: string[];
}

export interface SaldoResponse {
  tanggal: string;
  kas: Record<Kas, Uang>;
  total: Uang;
}

export interface MetadataRetensi {
  updated_at: string;
  updated_by: number | null;
  modified_at: string;
  modified_by: number | null;
  deleted_at: string | null;
  deleted_by: number | null;
  is_deleted: boolean;
}

export interface Barang extends MetadataRetensi {
  id: string;
  kode: string;
  nama: string;
  keterangan: string | null;
  kondisi: Kondisi;
  lokasi: string;
  penanggung_jawab: string;
  transaksi_id: string | null;
  dibuat_oleh: number;
  dibuat_pada: string;
}

export interface Peminjaman extends MetadataRetensi {
  id: string;
  barang_id: string;
  peminjam: string;
  tanggal_pinjam: string;
  rencana_kembali: string | null;
  tanggal_kembali: string | null;
  catatan: string | null;
  dibuat_oleh: number;
  dibuat_pada: string;
}

export interface DetailBarang extends Barang {
  peminjaman_aktif: Peminjaman | null;
}

export interface RiwayatKondisi extends MetadataRetensi {
  id: string;
  barang_id: string;
  kondisi_lama: Kondisi | null;
  kondisi_baru: Kondisi;
  catatan: string;
  diubah_oleh: number;
  waktu: string;
}

export interface UbahKondisiResponse {
  barang: Barang;
  riwayat: RiwayatKondisi;
}
```

Auth dan keuangan hanya memproyeksikan field pada tipe respons di atas.
Jangan mengharapkan seluruh metadata tabel database ikut muncul pada respons
akun/laporan/transaksi. Respons inventaris menyertakan `MetadataRetensi`.

## 5. Kesehatan aplikasi

### `GET /api/health`

- Akses: publik. Tanpa body atau query.
- Sukses: `200`, tipe `HealthResponse`.
- Kegunaan frontend: menguji koneksi API dan database.

Respons:

```json
{
  "status": "ok",
  "databaseTime": "2026-11-15T03:00:00.000Z"
}
```

Jika query database gagal: `503`, pesan `Database tidak tersedia`.

### `GET /api`

- Akses: semua akun, dengan Bearer token. Tanpa body atau query.
- Sukses: `200`, **teks biasa** `Hello World!`.
- Gunakan `response.text()` atau opsi `responseType: 'text'` pada helper.
- Endpoint ini bukan daftar menu, dashboard, atau daftar seluruh API.

## 6. Login dan akun pengguna

### `POST /api/auth/login`

- Akses: publik.
- Sukses: **`200`**, tipe `LoginResponse`.

Body:

```json
{
  "username": "bendahara_demo",
  "password": "ContohPassword123!"
}
```

| Field | Wajib | Validasi |
| --- | --- | --- |
| `username` | Ya | String 1–100 karakter; tidak mengandung NUL |
| `password` | Ya | String 1–128 karakter |

Username dicocokkan seperti yang diterima; jangan mengasumsikan backend otomatis
melakukan lowercase atau trim saat login.

Respons:

```json
{
  "access_token": "<token-yang-dikembalikan-backend>",
  "token_type": "Bearer",
  "expires_in": 28800,
  "user": {
    "id": 2,
    "username": "bendahara_demo",
    "nama": "Bendahara Demo",
    "peran": "bendahara",
    "aktif": true
  }
}
```

Error khusus: `400` body tidak valid; `401` dengan pesan
`Username atau password salah`; `429` jika melewati pembatasan percobaan.
Akun tidak ada, password salah, akun nonaktif, dan akun terhapus tidak dapat login.

Simpan hasil login pada pengelola sesi frontend. Checkbox ingat username boleh
menyimpan username, tetapi password dan token tidak perlu disimpan ke
`localStorage`. Penyimpanan password/autofill dikelola password manager browser.
Fitur tetap login lintas pembukaan browser memerlukan pengembangan sesi backend.

### `GET /api/auth/me`

- Akses: semua akun.
- Sukses: `200`, objek **`User` langsung**; bukan `{ "user": ... }`.
- Body/query: tidak ada.
- Error: `401` untuk token hilang/tidak valid/kedaluwarsa atau akun tidak aktif.
- Kegunaan frontend: memeriksa sesi dan mengambil profil/peran terbaru.

### `PATCH /api/auth/password`

- Akses: semua akun; mengganti password akun pemilik token.
- Sukses: `200`.

Body:

```json
{
  "currentPassword": "ContohPassword123!",
  "newPassword": "PasswordBaruContoh123!"
}
```

| Field | Validasi |
| --- | --- |
| `currentPassword` | String 1–128 karakter |
| `newPassword` | String 10–128 karakter |

Respons:

```json
{
  "message": "Password berhasil diubah"
}
```

Error khusus: `401` dengan pesan `Password saat ini salah` atau
`Password telah berubah, silakan coba lagi`; `429` untuk pembatasan percobaan.
Respons tidak menerbitkan token baru.

### `GET /api/users`

- Akses: admin.
- Sukses: `200`, **`User[]`** diurutkan berdasarkan ID naik.
- Body/query: tidak ada; belum ada pagination, pencarian, atau filter server.
- Akun nonaktif tetap masuk daftar; akun soft-deleted tidak ditampilkan.
- Kegunaan frontend: tabel pengelolaan pengguna.

### `GET /api/users/:id`

- Akses: admin. `id`: ID akun integer positif.
- Sukses: `200`, tipe **`User`**.
- Body/query: tidak ada.
- Error khusus: `400` ID tidak valid; `404` `Pengguna tidak ditemukan`.

### `POST /api/users`

- Akses: admin.
- Sukses: `201`, tipe **`User`**. Akun baru aktif secara default.

Body:

```json
{
  "username": "majelis_demo",
  "password": "ContohPassword123!",
  "nama": "Majelis Demo",
  "peran": "majelis"
}
```

| Field | Wajib | Validasi |
| --- | --- | --- |
| `username` | Ya | 3–100 karakter; huruf ASCII, angka, `_`, `.`, `-` |
| `password` | Ya | String 10–128 karakter dan Unicode valid |
| `nama` | Ya | String tidak kosong/whitespace saja; maksimum 200; tanpa NUL dan Unicode tidak valid |
| `peran` | Ya | `admin`, `bendahara`, atau `majelis` |

Nama disimpan setelah trim. `aktif` tidak merupakan field pembuatan akun; perubahan
status memakai PATCH. Error khusus: `409` `Username sudah digunakan`.
Respons tidak menyertakan password atau hash.

### `POST /api/auth/users`

Alias pembuatan akun yang masih terdaftar. Akses admin, body, validasi, respons
**`User`**, error, dan status **`201`** sama dengan `POST /api/users`.
Untuk kode frontend baru, gunakan `/api/users` agar konsisten dengan route detail,
edit, dan reset password.

### `PATCH /api/users/:id`

- Akses: admin. `id`: ID akun integer positif.
- Sukses: `200`, tipe **`User`** setelah perubahan.

Body:

```json
{
  "nama": "Majelis Demo Diperbarui",
  "peran": "majelis",
  "aktif": false
}
```

Field yang diizinkan: `nama`, `peran`, `aktif`. Kirim minimal satu field.
`nama`/`peran` mengikuti validasi pembuatan akun; `aktif` harus boolean asli.
Field yang dikirim tidak boleh `null`.

Username tidak dapat diganti melalui endpoint ini. Password memakai endpoint
khusus. Body kosong atau body yang hanya berisi field yang dibuang whitelist
menghasilkan `400` `Isi minimal satu perubahan pengguna`. Akun tidak ditemukan:
`404`. Akun yang dinonaktifkan ditolak pada request terproteksi berikutnya.

### `POST /api/users/:id/reset-password`

- Akses: admin. `id`: ID akun target.
- Sukses: **`200`**, tipe **`User`** akun target.

Body:

```json
{
  "password": "PasswordResetContoh123!"
}
```

Password wajib string 10–128 karakter. Tidak meminta password lama target.
Error khusus: `400` ID/password tidak valid; `404` akun tidak ditemukan.
Respons tidak mengembalikan password baru atau token.

## 7. Keuangan

Semua pembacaan memerlukan token. Penulisan dilakukan admin atau bendahara,
kecuali penguncian mode persetujuan aktif oleh admin atau majelis. Setup saldo
awal khusus admin. Nominal respons menggunakan string.
Kontrak bisnis tambahan tersedia pada [API-KEUANGAN.md](API-KEUANGAN.md).

### `GET /api/saldo/awal` dan `POST /api/saldo/awal`

Khusus admin; gunakan untuk halaman Setup saldo awal, bukan data dummy.
GET mengembalikan status 200; POST sukses 201 dengan bentuk respons yang sama:

```ts
{
  per_tanggal: '2026-11-08', lengkap: boolean, dapat_diisi: boolean,
  saldo: { kas: Kas, nominal: string, per_tanggal: string }[]
}
```

POST menerima body:

```ts
{
  per_tanggal: '2026-11-08',
  kas: { gereja: string, pusat: string, diakonia: string, pembangunan: string },
  dikonfirmasi: true,
  catatan: string
}
```

Nominal wajib string desimal kanonik nonnegatif sampai `9223372036854775807`.
Jangan konversi ke Number atau isi nilai default rekaan. Keempat input wajib,
catatan pemeriksaan bersama bendahara wajib trim 1–1000 karakter, dan checkbox
konfirmasi wajib dicentang. Tanggal baseline tetap `2026-11-08` sesuai database.
Server mencatat actor dan catatan dalam audit pada transaksi yang sama.

Tampilkan form hanya ketika `dapat_diisi` true. Setelah sukses, tampilkan saldo
tersimpan sebagai baca saja. Jika ada data parsial, soft-deleted, atau laporan,
setup ditolak (409); arahkan ke operator, jangan menawarkan reset/upsert.
Error lain: 400 body salah, 401 sesi tidak valid, 403 bukan admin. Admin tetap
tidak boleh menimpa saldo awal atau mengubah laporan terkunci.

### `GET /api/laporan`

- Akses: semua akun.
- Sukses: `200`, tipe **`Laporan[]`**, tanggal terbaru lebih dahulu.
- Body/query: tidak ada; belum ada pagination atau filter server.
- Daftar kosong menghasilkan `[]`.
- Kegunaan frontend: daftar laporan mingguan dan pemilihan laporan.

### `POST /api/laporan`

- Akses: admin atau bendahara.
- Sukses: `201`, tipe **`Laporan`** dengan `terkunci: false`.

Body:

```json
{
  "tanggal": "2026-11-15"
}
```

`tanggal` wajib tanggal valid `YYYY-MM-DD` dan harus hari Minggu. Aturan urutan:

1. Empat saldo awal terverifikasi per `2026-11-08` harus sudah tersedia.
2. Laporan pertama harus `2026-11-15`.
3. Berikutnya tepat tujuh hari setelah tanggal laporan terakhir.
4. Laporan sebelumnya harus sudah terkunci dan tidak soft-deleted.

Respons contoh:

```json
{
  "id": 1,
  "tanggal": "2026-11-15",
  "terkunci": false,
  "dibuat_oleh": 2,
  "dibuat_pada": "2026-11-15T03:00:00.000Z",
  "dikunci_oleh": null,
  "dikunci_pada": null,
  "disetujui_oleh": null,
  "disetujui_pada": null
}
```

Error khusus: `400` tanggal tidak valid/bukan Minggu; `409` saldo awal belum
lengkap, laporan sebelumnya belum terkunci/terhapus, atau tanggal berikutnya salah.
Pesan konflik tanggal menyebutkan tanggal berikutnya yang harus digunakan.

### `GET /api/laporan/:id`

- Akses: semua akun. `id`: ID laporan integer positif.
- Sukses: `200`, tipe **`DetailLaporan`**.
- Body/query: tidak ada.
- Error khusus: `400` ID tidak valid; `404` laporan tidak ditemukan;
  `409` saldo awal belum diverifikasi.

Objek tingkat atas:

| Properti | Isi untuk UI |
| --- | --- |
| `laporan` | Identitas, tanggal, status kunci, dan pelaku |
| `kas.gereja` | Saldo lalu/akhir, transaksi masuk/keluar, serta total Kas Gereja |
| `kas.pusat` | Ringkasan Kas Pusat |
| `kas.diakonia` | Ringkasan Kas Diakonia |
| `kas.pembangunan` | Ringkasan Kas Pembangunan |
| `persembahan_bulanan` | Daftar persembahan |
| `total_persembahan` | Total nominal persembahan laporan |
| `total_saldo_lalu` | Total saldo keempat kas sampai tujuh hari sebelum tanggal laporan |
| `total_saldo_akhir` | Total saldo keempat kas sampai tanggal laporan |
| `rekonsiliasi` | Rekonsiliasi yang sudah dicatat, bisa belum lengkap |

Masing-masing kas selalu tersedia. `penerimaan`/`pengeluaran` berupa array
`Transaksi`, diurutkan tanggal lalu ID. Persembahan sudah termasuk penerimaan
Kas Gereja; jangan menjumlahkannya lagi ke total penerimaan.

### `POST /api/laporan/:id/transaksi`

- Akses: admin atau bendahara. `id`: ID laporan terbuka.
- Sukses: `201`, tipe **`Transaksi`**.

Body:

```json
{
  "kas": "gereja",
  "jenis": "masuk",
  "uraian": "Penerimaan kegiatan contoh",
  "nominal": "25000",
  "tanggal": "2026-11-15",
  "koreksi_dari": null
}
```

| Field | Wajib | Validasi |
| --- | --- | --- |
| `kas` | Ya | Salah satu empat kas |
| `jenis` | Ya | `masuk` atau `keluar` |
| `uraian` | Ya | Teks tidak kosong; maksimum 2000 karakter; disimpan setelah trim |
| `nominal` | Ya | Rupiah bulat positif sesuai konvensi nominal |
| `tanggal` | Ya | Tanggal valid, tidak melewati tanggal laporan |
| `koreksi_dari` | Tidak | ID transaksi positif; string direkomendasikan; boleh `null` |

Contoh respons:

```json
{
  "id": "10",
  "laporan_id": 1,
  "kas": "gereja",
  "jenis": "masuk",
  "uraian": "Penerimaan kegiatan contoh",
  "nominal": "25000",
  "tanggal": "2026-11-15",
  "koreksi_dari": null,
  "dibuat_oleh": 2,
  "dibuat_pada": "2026-11-15T03:00:00.000Z"
}
```

Jika `koreksi_dari` diisi, transaksi asal harus berada pada laporan sebelumnya
yang sudah terkunci. Koreksi harus dimasukkan ke laporan terbuka berikutnya
setelah laporan asal. Jelaskan alasan koreksi pada uraian.

Saldo periode dikelompokkan menurut tanggal **laporan**, bukan tanggal transaksi.
Tanggal transaksi yang lebih lama tidak menulis ulang saldo laporan lama.
Larangan saldo negatif belum diaktifkan pada implementasi saat ini.

Error khusus: `400` body/tanggal/referensi koreksi salah; `404` laporan tidak ada;
`409` laporan terkunci atau koreksi tidak dimasukkan ke laporan terbuka berikutnya.

### `POST /api/laporan/:id/persembahan`

- Akses: admin atau bendahara. `id`: ID laporan terbuka.
- Sukses: `201`, tipe **`TambahPersembahanResponse`**.

Body:

```json
{
  "nama": "Jemaat Contoh",
  "bulan": "2026-11-01",
  "tanggal": "2026-11-15",
  "nominal": "50000"
}
```

`nama` wajib teks tidak kosong, maksimum 2000 karakter, disimpan setelah trim.
`bulan` wajib tanggal valid **hari pertama bulan**. `tanggal` adalah tanggal
transaksi dan tidak boleh melewati tanggal laporan. `nominal` wajib positif.

Respons berisi `persembahan`, `transaksi`, dan `peringatan`. Backend membuat
persembahan serta transaksi masuk Kas Gereja sekaligus. Frontend cukup memanggil
endpoint ini satu kali; tidak perlu POST transaksi masuk kedua.

Nama setelah trim dan perbandingan tanpa membedakan kapital, dengan bulan yang
sama di laporan mana pun, menghasilkan peringatan:

```json
[
  "Nama dan bulan persembahan sudah tercatat"
]
```

Peringatan tidak membatalkan penyimpanan: status tetap `201`. Jika tidak ada
duplikasi, `peringatan` adalah `[]`. Tampilkan sebagai pemberitahuan, bukan error
request. Error khusus: `400` validasi/tanggal; `404` laporan tidak ada;
`409` laporan terkunci.

### `POST /api/laporan/:id/rekonsiliasi`

- Akses: admin atau bendahara. `id`: ID laporan terbuka.
- Sukses: `201`, tipe **`Rekonsiliasi`**, termasuk saat memperbarui snapshot yang ada.

Body:

```json
{
  "kas": "gereja",
  "saldo_fisik": "25000"
}
```

Satu request untuk satu kas. `saldo_fisik` wajib rupiah bulat **nol atau positif**.
Backend menghitung `saldo_sistem` dan `selisih = saldo_fisik - saldo_sistem`.
Jangan mengirim kedua nilai hasil hitung tersebut dalam body.

Request ulang pada kas/laporan yang sama memperbarui snapshot, pemeriksa, dan
waktu. Selisih nonnol boleh disimpan, tetapi harus diselesaikan sebelum penguncian.

Error khusus: `400` body salah; `404` laporan tidak ada; `409` laporan terkunci,
saldo awal belum lengkap, snapshot yang dihapus belum dipulihkan, atau saldo/selisih
melebihi batas penyimpanan.

### `POST /api/laporan/:id/kunci`

- Akses: **admin pada kedua mode; bendahara jika mode persetujuan mati; majelis jika aktif**.
- Sukses: `201`, tipe **`Laporan`**, `terkunci: true`.

Body:

```json
{}
```

Body juga boleh tidak dikirim. Tidak menerima `approved`, `persetujuan`, atau
field tambahan lain dari klien.

Mode ditentukan konfigurasi backend `REQUIRE_MAJELIS_APPROVAL`, default `false`.
Frontend belum mempunyai endpoint untuk membaca konfigurasi ini; sesuaikan tampilan
tombol dengan mode deployment yang ditetapkan pengelola.

Syarat penguncian:

1. Laporan masih terbuka dan empat saldo awal tersedia.
2. Keempat kas sudah memiliki rekonsiliasi.
3. Snapshot saldo sistem masih sama dengan saldo terbaru.
4. Semua selisih nol.
5. Jika persetujuan aktif, penyetuju (majelis atau admin) bukan penginput transaksi terakhir.

Jika berhasil pada mode persetujuan aktif, backend juga mengisi
`disetujui_oleh`/`disetujui_pada`. Penguncian bersifat permanen melalui API saat ini.
Setelah sukses, frontend menampilkan laporan baca saja.

Error khusus: `403` peran pengunci salah; `404` laporan tidak ada; `409` sudah
terkunci, rekonsiliasi tidak lengkap/kedaluwarsa/berselisih, saldo awal belum
lengkap, atau penyetuju sama dengan penginput terakhir.

### `GET /api/saldo`

- Akses: semua akun.
- Sukses: `200`, tipe **`SaldoResponse`**.
- Query wajib: `tanggal=YYYY-MM-DD`, minimum `2026-11-08`.
- Body: tidak ada.

Contoh request:

```http
GET /api/saldo?tanggal=2026-11-15
Authorization: Bearer <access_token>
```

Respons ilustrasi:

```json
{
  "tanggal": "2026-11-15",
  "kas": {
    "gereja": "125000",
    "pusat": "100000",
    "diakonia": "100000",
    "pembangunan": "100000"
  },
  "total": "425000"
}
```

Saldo mencakup transaksi pada laporan bertanggal sampai tanggal query, termasuk
laporan terbuka. Error khusus: `400` query hilang/tidak valid/terlalu awal;
`409` empat saldo awal belum diverifikasi.

### Urutan kerja halaman keuangan

1. Ambil daftar laporan dan pilih/buat laporan yang sesuai urutan.
2. Ambil detail untuk tabel transaksi, persembahan, dan ringkasan kas.
3. Setelah POST transaksi/persembahan, ambil ulang detail dan saldo terkait.
4. Input rekonsiliasi untuk keempat kas menggunakan hitungan fisik.
5. Jika ada transaksi baru setelah rekonsiliasi, hitung dan rekonsiliasi ulang.
6. Tampilkan konfirmasi sebelum POST penguncian, lalu ambil ulang detail.

Saldo awal merupakan persiapan operasional terverifikasi di database dan belum
memiliki endpoint input. Jangan membuat nominal awal rekaan dari frontend untuk
menghilangkan error `409`.

## 8. Inventaris

Semua pembacaan tersedia untuk akun aktif. Semua penulisan hanya untuk admin.
ID barang, riwayat, transaksi terkait, dan peminjaman dipertahankan sebagai string.

### `GET /api/inventaris`

- Akses: semua akun.
- Sukses: `200`, tipe **`Barang[]`**, urutan ID terbaru lebih dahulu.
- Body/query: tidak ada; belum ada pagination, pencarian, atau filter server.
- Barang terhapus tidak muncul. Daftar kosong adalah `[]`.
- Daftar belum menyertakan `peminjaman_aktif`; gunakan detail barang atau daftar
  peminjaman untuk memeriksa status pinjam.

### `POST /api/inventaris`

- Akses: admin.
- Sukses: `201`, tipe **`Barang`** dengan metadata retensi.

Body:

```json
{
  "kode": "INV-CONTOH-001",
  "nama": "Kursi Contoh",
  "lokasi": "Aula",
  "penanggung_jawab": "Petugas Contoh",
  "kondisi": "baik",
  "keterangan": "Barang untuk kegiatan",
  "transaksi_id": null
}
```

| Field | Wajib | Validasi |
| --- | --- | --- |
| `kode` | Ya | Teks setelah trim 1–100 karakter; unik |
| `nama` | Ya | Teks setelah trim 1–200 karakter |
| `lokasi` | Ya | Teks setelah trim 1–200 karakter |
| `penanggung_jawab` | Ya | Teks setelah trim 1–200 karakter |
| `kondisi` | Tidak | `baik`, `rusak`, `hilang`; default `baik` jika tidak dikirim |
| `keterangan` | Tidak | `null` atau teks setelah trim 1–2000 karakter |
| `transaksi_id` | Tidak | `null` atau string ID transaksi pengeluaran aktif |

Teks tidak boleh mengandung NUL. Untuk field opsional kosong di form, kirim
`null` atau hilangkan field; string kosong/whitespace saja ditolak.
`transaksi_id` berupa JSON number ditolak. Transaksi terkait harus berjenis
`keluar`, tidak terhapus, dan laporan induknya tidak terhapus. Laporan sumber
yang sudah terkunci tetap boleh menjadi bukti pembelian.

Pembuatan barang juga mencatat riwayat awal, dengan `kondisi_lama: null` dan
`catatan: "Kondisi awal"`. Riwayat tersebut dibaca lewat endpoint riwayat.

Error khusus: `400` field/relasi salah; `409` kode barang sudah digunakan.
Kode barang soft-deleted tetap menempati kode uniknya.

### `GET /api/inventaris/:id`

- Akses: semua akun. `id`: string ID barang.
- Sukses: `200`, tipe **`DetailBarang`**.
- Body/query: tidak ada.
- Respons berisi seluruh field `Barang` ditambah
  `peminjaman_aktif: Peminjaman | null`.
- Error khusus: `400` ID tidak valid; `404` barang tidak ada atau terhapus.

Gunakan `peminjaman_aktif !== null` untuk menampilkan status sedang dipinjam.
Field `kondisi` menyatakan keadaan fisik, bukan status peminjaman.

### `PATCH /api/inventaris/:id`

- Akses: admin.
- Sukses: `200`, tipe **`Barang`** setelah perubahan.

Body:

```json
{
  "nama": "Kursi Contoh Diperbarui",
  "lokasi": "Ruang Pertemuan",
  "keterangan": null
}
```

Kirim minimal satu field dari `kode`, `nama`, `lokasi`, `penanggung_jawab`,
`keterangan`, `transaksi_id`. Validasi mengikuti pembuatan barang. Dua field
terakhir boleh `null` untuk menghapus nilainya; field teks wajib tidak boleh `null`.

`kondisi` tidak termasuk field PATCH. Perubahan kondisi memakai endpoint khusus
agar riwayat tercatat. Error khusus: `400` body kosong/field tidak dikenal/relasi
salah; `404` barang tidak ada/terhapus; `409` kode unik bertabrakan.

### `DELETE /api/inventaris/:id`

- Akses: admin.
- Sukses: **`200` dengan objek `Barang`**, bukan `204`.
- Body: tidak dikirim atau objek kosong.

Body contoh:

```json
{}
```

Penghapusan adalah **soft-delete**: `is_deleted: true`, dan metadata penghapusan
diisi backend. Setelah itu barang hilang dari daftar normal dan detail normal
menghasilkan `404`. Riwayat tersimpan untuk retensi.

Error khusus: `400` body memuat field; `404` barang tidak ada/sudah terhapus;
`409` `Barang masih dipinjam`.

Frontend dapat menghapus baris dari state tabel atau mengambil ulang daftar.
Untuk tombol undo, simpan ID barang yang baru dihapus agar dapat memanggil pulihkan.

### `POST /api/inventaris/:id/pulihkan`

- Akses: admin.
- Sukses: `201`, tipe **`Barang`**, `is_deleted: false`.
- Body: tidak dikirim atau `{}`.

Body:

```json
{}
```

Pemulihan mengembalikan barang yang soft-deleted dan membersihkan metadata
penghapusan. Error khusus: `400` ID/body tidak valid; `404` barang tidak ditemukan;
`409` `Barang masih aktif`.

Belum ada endpoint daftar barang terhapus. Frontend harus mengetahui ID dari
operasi penghapusan sebelumnya atau dari pengelola data.

### `GET /api/inventaris/:id/riwayat-kondisi`

- Akses: semua akun.
- Sukses: `200`, tipe **`RiwayatKondisi[]`**, urutan waktu lalu ID naik.
- Body/query: tidak ada.
- Riwayat awal mempunyai `kondisi_lama: null`.
- Error khusus: `400` ID salah; `404` barang tidak ada/terhapus.
- Riwayat bersifat append-only dan belum mempunyai API edit/hapus.

### `POST /api/inventaris/:id/kondisi`

- Akses: admin.
- Sukses: `201`, tipe **`UbahKondisiResponse`**: `{ barang, riwayat }`.

Body:

```json
{
  "kondisi": "rusak",
  "catatan": "Sandaran perlu diperbaiki"
}
```

`kondisi` wajib salah satu `baik`, `rusak`, `hilang`. `catatan` wajib teks setelah
trim 1–2000 karakter. Error khusus: `400` validasi; `404` barang tidak ada/terhapus;
`409` `Kondisi barang tidak berubah` jika kondisi baru sama dengan kondisi sekarang.

Setelah sukses, perbarui barang dan ambil ulang riwayat kondisi.

### `GET /api/inventaris/:id/peminjaman`

- Akses: semua akun.
- Sukses: `200`, tipe **`Peminjaman[]`**.
- Body/query: tidak ada.
- Urutan tanggal pinjam menurun, lalu ID menurun. Daftar mencakup pinjaman aktif
  serta pinjaman yang sudah kembali; record soft-deleted tidak ditampilkan.
- `tanggal_kembali: null` menandakan pinjaman aktif.
- Error khusus: `400` ID salah; `404` barang tidak ada/terhapus.

### `POST /api/inventaris/:id/peminjaman`

- Akses: admin.
- Sukses: `201`, tipe **`Peminjaman`** dengan `tanggal_kembali: null`.

Body:

```json
{
  "peminjam": "Petugas Contoh",
  "tanggal_pinjam": "2026-11-16",
  "rencana_kembali": "2026-11-18",
  "catatan": "Dipakai untuk kegiatan"
}
```

| Field | Wajib | Validasi |
| --- | --- | --- |
| `peminjam` | Ya | Teks setelah trim 1–200 karakter |
| `tanggal_pinjam` | Ya | Tanggal valid `YYYY-MM-DD` |
| `rencana_kembali` | Tidak | `null` atau tanggal valid; tidak sebelum tanggal pinjam |
| `catatan` | Tidak | `null` atau teks setelah trim 1–2000 karakter |

Hanya satu pinjaman aktif per barang. Implementasi saat ini belum membatasi
peminjaman berdasarkan kondisi `baik`/`rusak`/`hilang`.
Error khusus: `400` validasi; `404` barang tidak ada/terhapus;
`409` `Barang masih dipinjam` atau konflik pinjaman aktif.

### `POST /api/inventaris/:id/peminjaman/:loanId/kembali`

- Akses: admin. `id` dan `loanId`: string ID.
- Sukses: `201`, tipe **`Peminjaman`** yang diperbarui.

Body:

```json
{
  "tanggal_kembali": "2026-11-18",
  "catatan": "Sudah diterima kembali"
}
```

`tanggal_kembali` wajib tanggal valid, tidak sebelum tanggal pinjam.
`catatan` opsional: hilangkan untuk mempertahankan catatan lama, isi `null`
untuk menghapus catatan, atau isi teks setelah trim 1–2000 karakter untuk mengganti.

Pinjaman harus milik barang pada URL. Error khusus: `400` ID/tanggal/catatan salah;
`404` barang atau pinjaman tidak ditemukan; `409` `Barang sudah dikembalikan`.
Setelah sukses, ambil ulang detail barang dan daftar peminjaman.

## 9. Penanganan error

Format error HTTP aplikasi umumnya:

```json
{
  "message": "Token diperlukan",
  "error": "Unauthorized",
  "statusCode": 401
}
```

Pesan validasi DTO dapat berbentuk array:

```json
{
  "message": ["Password minimal 10 karakter"],
  "error": "Bad Request",
  "statusCode": 400
}
```

Jangan mewajibkan properti `error` selalu tersedia. Respons pembatasan percobaan,
misalnya, dapat hanya berisi `statusCode` dan `message`. Respons error proxy atau
platform juga dapat bukan JSON.

| Status | Makna | Penanganan frontend |
| --- | --- | --- |
| 400 | Input/JSON/ID tidak valid | Tampilkan pesan pada form dan perbaiki input |
| 401 pada login | Kredensial tidak diterima | Tampilkan error login |
| 401 pada endpoint terproteksi | Token/akun tidak dapat digunakan | Hapus sesi frontend dan minta login kembali |
| 403 | Akun terautentikasi tetapi peran tidak diizinkan | Tampilkan akses ditolak; sesi tidak perlu dihapus |
| 404 | Resource tidak ditemukan atau tidak terlihat karena soft-delete | Tampilkan keadaan tidak ditemukan, ambil ulang daftar jika perlu |
| 409 | Konflik status/aturan bisnis/keunikan | Tampilkan pesan dan segarkan data; jangan mengulang POST secara otomatis |
| 429 | Terlalu banyak percobaan | Hentikan submit berulang dan tunggu sebelum mencoba lagi |
| 500 | Error internal yang tidak dipetakan | Tampilkan kegagalan dan simpan konteks request tanpa rahasia untuk investigasi |
| 503 | Database tidak tersedia pada health check | Tampilkan layanan belum tersedia |
| Tidak ada status HTTP | Request gagal sebelum mendapat respons | Periksa koneksi, origin, dan CORS; akhiri loading |

Login dan perubahan password memiliki pembatasan **5 percobaan per IP per handler
dalam jendela 60 detik** pada instance proses/Worker yang menangani request.
Perhitungan mencakup request yang masuk, bukan hanya password salah. Request
berlebih mendapat `429` dan header `Retry-After` dalam detik. Penyimpanan pembatasan
saat ini berada dalam memori instance, bukan penghitung terdistribusi.

Untuk request browser lintas origin, `Retry-After` belum dicantumkan dalam
`exposedHeaders` CORS Worker, sehingga header tersebut dapat tidak terbaca dari
JavaScript. Status dan body error tetap dapat ditangani pada origin yang diizinkan.

## 10. Contoh integrasi React

### Helper request

Contoh file frontend: `src/lib/api.ts`. Fungsi menambahkan `/api` satu kali,
memasang Bearer token bila diberikan, membaca body, dan menolak Promise untuk
status HTTP gagal. Generic `T` adalah tipe yang diharapkan frontend; bukan
validator respons saat runtime.

```ts
export class ApiError extends Error {
  readonly status: number;
  readonly retryAfter: string | null;

  constructor(
    status: number,
    message: string,
    retryAfter: string | null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

type ApiOptions = Omit<RequestInit, 'body'> & {
  token?: string;
  json?: unknown;
  responseType?: 'json' | 'text';
};

const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '');

export async function apiRequest<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const { token, json, responseType = 'json', ...init } = options;
  const headers = new Headers(init.headers);
  headers.set('Accept', responseType === 'text' ? 'text/plain' : 'application/json');

  if (json !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_ORIGIN}/api${path}`, {
    ...init,
    headers,
    ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
  });

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = raw;
    }
  }

  if (!response.ok) {
    let message = `Request gagal (${response.status})`;
    if (typeof payload === 'object' && payload !== null && 'message' in payload) {
      const value = payload.message;
      if (typeof value === 'string') message = value;
      if (Array.isArray(value)) {
        const messages = value.filter((item): item is string => typeof item === 'string');
        if (messages.length) message = messages.join(', ');
      }
    }

    throw new ApiError(response.status, message, response.headers.get('Retry-After'));
  }

  return (responseType === 'text' ? raw : payload) as T;
}
```

`path` pada helper adalah bagian sesudah `/api`, misalnya `/users`, bukan
`/api/users`. HTTP default adalah GET; GET tidak memerlukan `json` atau body.
Properti `signal` dari `RequestInit` dapat dipakai untuk membatalkan request
ketika halaman berganti atau pencarian diganti.

### Login dan loading global

Contoh `handleSubmit` di dalam komponen login; state form dan hook diambil pada
bagian atas komponen. Import tipe dari `src/types/api.ts` dan helper di atas.
`setSession` serta `setError` adalah setter state komponen aplikasi.

```tsx
import type { SubmitEvent } from 'react';
import { apiRequest } from '@/lib/api';
import type { LoginResponse } from '@/types/api';

async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
  event.preventDefault();
  if (loading) return;
  setError('');

  try {
    await withLoading(async () => {
      const result = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        json: { username, password },
      });
      setSession(result);
      setPassword('');
    });
  } catch (error) {
    setError(error instanceof Error ? error.message : 'Login gagal');
  }
}
```

Gunakan `const { isLoading: loading, withLoading } = useLoading()` pada komponen
di bawah `LoadingProvider`. Semua proses GET/POST/PATCH/DELETE yang dibungkus
`withLoading` ikut penghitung global. Request langsung tanpa pembungkus tersebut
tidak ikut dihitung. Tunggu pembacaan JSON dan pembaruan data di dalam callback.

### Contoh pemanggilan endpoint lain

Contoh berikut ditempatkan di fungsi async/event handler komponen, dengan sesi
login yang masih tersedia. Import tipe yang digunakan dari `src/types/api.ts` dan
`apiRequest` dari `src/lib/api.ts`. Setiap blok adalah contoh terpisah.

Pembacaan berikut dapat digunakan semua peran:

```ts
const token = session.access_token;

const profil = await apiRequest<User>('/auth/me', { token });

const laporan = await apiRequest<Laporan[]>('/laporan', { token });

const detail = await apiRequest<DetailLaporan>(`/laporan/${laporanId}`, { token });

const tanggal = new URLSearchParams({ tanggal: '2026-11-15' });
const saldo = await apiRequest<SaldoResponse>(`/saldo?${tanggal}`, { token });

const barang = await apiRequest<Barang[]>('/inventaris', { token });
```

Penulisan transaksi berikut memerlukan sesi **bendahara**:

```ts
const token = session.access_token;

const transaksi = await apiRequest<Transaksi>(`/laporan/${laporanId}/transaksi`, {
  method: 'POST',
  token,
  json: {
    kas: 'gereja',
    jenis: 'masuk',
    uraian: 'Penerimaan kegiatan contoh',
    nominal: '25000',
    tanggal: '2026-11-15',
  },
});
```

Pengelolaan pengguna dan barang berikut memerlukan sesi **admin**. Contoh DELETE
dan pemulihan dipanggil dari tombol masing-masing:

```ts
const token = session.access_token;

const pengguna = await apiRequest<User[]>('/users', { token });

const hasilHapus = await apiRequest<Barang>(`/inventaris/${barangId}`, {
  method: 'DELETE',
  token,
});

const hasilPulihkan = await apiRequest<Barang>(`/inventaris/${barangId}/pulihkan`, {
  method: 'POST',
  token,
  json: {},
});
```

`laporanId` adalah number dan `barangId` adalah string dari resource yang dipilih
pengguna. Hak akses ditentukan oleh akun pemilik token, bukan oleh nama variabel.

### Format rupiah tanpa kehilangan presisi

```ts
export function formatRupiah(value: string): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(BigInt(value));
}
```

Untuk input nominal, simpan state sebagai string digit. Jangan mengirim hasil
format tampilan seperti `Rp25.000`, dan jangan mengirim nilai `BigInt` langsung
sebagai JSON. Contoh pengiriman: `json: { nominal: nominalInput }`.

### Loading, error, dan pemuatan ulang data

- Awali request dari event handler atau effect yang sesuai, bukan saat fungsi
  komponen sedang merender JSX.
- Pada GET di effect, gunakan `AbortController`/cleanup agar hasil lama tidak
  menggantikan pilihan resource yang lebih baru.
- Hentikan loading saat berhasil maupun gagal. Array kosong adalah respons
  selesai dan ditampilkan sebagai keadaan belum ada data.
- Setelah POST/PATCH/DELETE, perbarui state dari hasil yang dikembalikan atau
  lakukan GET ulang pada resource terkait.
- Jangan otomatis mengulangi POST transaksi, persembahan, atau peminjaman setelah
  koneksi putus: belum ada kontrak idempotency key. Periksa data terbaru terlebih dahulu.
- Tampilkan `peringatan` persembahan secara terpisah dari error HTTP.
- Checkbox ingat username mengisi form; ia tidak memperpanjang token atau membuat
  sesi autentikasi persisten.

## 11. Pemetaan halaman frontend

| Halaman/komponen | API utama | Tindakan setelah sukses |
| --- | --- | --- |
| Login | `POST /api/auth/login` | Simpan sesi di pengelola autentikasi, tampilkan halaman sesuai peran |
| Profil | `GET /api/auth/me` | Tampilkan nama, username, peran, status |
| Ganti password | `PATCH /api/auth/password` | Tampilkan pesan berhasil |
| Pengguna — admin | CRUD yang tersedia pada `/api/users` dan reset password | Muat ulang daftar/detail |
| Dashboard saldo | `GET /api/saldo?tanggal=...` | Format nominal sebagai rupiah |
| Daftar laporan | `GET /api/laporan`, `POST /api/laporan` | Buka detail laporan terpilih |
| Detail laporan | `GET /api/laporan/:id` | Tampilkan empat kas, transaksi, persembahan, rekonsiliasi |
| Form transaksi | `POST /api/laporan/:id/transaksi` | Segarkan detail/saldo |
| Form persembahan | `POST /api/laporan/:id/persembahan` | Segarkan detail dan tampilkan peringatan jika ada |
| Rekonsiliasi | `POST /api/laporan/:id/rekonsiliasi` | Perbarui empat snapshot sebelum penguncian |
| Konfirmasi kunci | `POST /api/laporan/:id/kunci` | Tampilkan laporan baca saja |
| Daftar barang | `GET /api/inventaris` | Tampilkan barang aktif |
| Form barang — admin | `POST /api/inventaris`, `PATCH /api/inventaris/:id` | Segarkan daftar/detail |
| Detail barang | `GET /api/inventaris/:id` | Tampilkan kondisi dan pinjaman aktif |
| Kondisi barang | GET riwayat dan POST kondisi | Segarkan barang/riwayat |
| Peminjaman | GET/POST peminjaman dan POST kembali | Segarkan pinjaman/detail barang |
| Hapus/pulihkan barang — admin | DELETE barang dan POST pulihkan | Segarkan daftar; simpan ID untuk undo |

## 12. Fitur yang belum mempunyai endpoint

Jangan membuat integrasi frontend dengan mengasumsikan endpoint berikut sudah ada:

- Registrasi publik, logout server, refresh token, lupa password melalui email,
  atau sesi remember-me berbasis cookie.
- DELETE akun. Untuk menonaktifkan akun gunakan `PATCH /api/users/:id` dengan
  `aktif: false`.
- PATCH/DELETE transaksi atau persembahan, pembukaan kunci laporan, transfer kas
  khusus, atau input saldo awal dari frontend.
- Export PDF/Excel, dashboard agregat terpisah, atau pembacaan audit log.
- Daftar sampah inventaris, pagination/filter server, perubahan kondisi lewat
  PATCH barang, atau edit riwayat kondisi/pinjaman yang sudah dikembalikan.
- `/api/keuangan`: API keuangan aktif memakai `/api/laporan` dan `/api/saldo`.

## 13. Sumber kontrak

- [Entry point NestJS](../src/main.ts) dan [Worker/CORS](../src/workers.ts).
- [Controller auth](../src/auth/auth.controller.ts), [controller pengguna](../src/auth/users.controller.ts),
  [guard JWT](../src/auth/jwt-auth.guard.ts), dan [pembatasan percobaan](../src/auth/login-throttle.guard.ts).
- [Service auth](../src/auth/auth.service.ts), [repository pengguna](../src/auth/users.repository.ts),
  serta DTO dalam `src/auth/dto/`.
- [Controller keuangan](../src/keuangan/keuangan.controller.ts),
  [parser keuangan](../src/keuangan/dto/finance.dto.ts),
  [service](../src/keuangan/keuangan.service.ts), dan
  [repository keuangan](../src/keuangan/keuangan.repository.ts).
- [Controller inventaris](../src/inventaris/inventaris.controller.ts),
  [parser inventaris](../src/inventaris/dto/inventaris.dto.ts),
  [service](../src/inventaris/inventaris.service.ts), dan
  [repository inventaris](../src/inventaris/inventaris.repository.ts).
- [Matriks route dan akses](../test/api-matrix.e2e-spec.ts),
  [kontrak HTTP inventaris](../src/inventaris/inventaris.http.spec.ts), dan
  [kontrak HTTP keuangan](../src/keuangan/keuangan.http.spec.ts).

Bila implementasi backend berubah, cocokkan kembali route, DTO, status, dan bentuk
respons sebelum memperbarui frontend.
