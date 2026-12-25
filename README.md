# manajemen-operasional-maggot

Ini adalah sistem manajemen operasional maggot yang bisa memprediksi tanggal panen dan berat panen maggot basah dengan siklus panen harian, dengan 3 aktor manusia dan 1 aktor sistem. Sistem ini *pure software* tanpa menggunakan IoT ataupun sensor.

Struktur proyek monorepo dengan pengelompokan **berbasis fungsi** dan penamaan **bahasa Indonesia penuh (tanpa singkatan)** di kode backend dan website agar mudah dibaca.

## Struktur Backend (`backend/src/`)
- `pengaturan/` — `lingkungan.js`, `basisData.js`, `otorisasi.js`, `penangananKesalahan.js`
- `autentikasi/` — `ruteAutentikasi.js`
- `prediksi/` — `perhitunganDerajatHari.js`, `perhitunganMetrik.js`, `mesinPrediksi.js`, `ruteModelPrediksi.js`
- `limbah-masuk/` — `rekonsiliasiHarian.js`, `ruteLimbahMasuk.js`
- `master-data/` — `ruteMasterData.js`
- `batch/` — `ruteBatch.js`
- `anomali/` — `ruteAnomali.js`
- `laporan-manajer/` — `ruteLaporanManajer.js`
- `sinkronisasi-operator/` — `ruteOperator.js`
- `aplikasi.js` & `server.js`

## Struktur Web (`web/src/`)
- `umum/` — `klienApi.js`, `formatTampilan.js`
- `autentikasi/` — `HalamanMasuk.jsx`
- `beranda/` — `HalamanBeranda.jsx`
- `proyeksi-panen/` — `HalamanProyeksiPanen.jsx`
- `batch/` — `HalamanBatch.jsx`
- `limbah-masuk/` — `HalamanLimbahMasuk.jsx`
- `master-data/` — `HalamanMasterData.jsx`
- `anomali/` — `HalamanAnomali.jsx`
- `model-prediksi/` — `HalamanModelPrediksi.jsx`
- `Aplikasi.jsx`, `styles.css`, `main.jsx`

## Cara Menjalankan
1. Buka **Docker Desktop** dari Start Menu Windows, lalu tunggu sampai ikon paus aktif.
2. Jalankan PostgreSQL, migrasi, dan data contoh:
   ```powershell
   docker compose up -d
   cd backend
   npm run db:migrate
   npm run db:seed
   ```
3. Jalankan backend dan website:
   ```powershell
   # Terminal 1
   cd backend; npm run dev

   # Terminal 2
   cd web; npm run dev
   ```
- Website: `http://localhost:5173`
- API Backend: `http://localhost:4000` (cek kesehatan: `GET /api/health`)

## Akun Demo (Hasil Seed)
| Peran | Nama Pengguna | Kata Sandi |
|---|---|---|
| Admin Produksi | `admin` | `admin123` |
| Manajer (Hanya Baca) | `manajer` | `manajer123` |
| Operator (Mobile Flutter) | `operator` | `operator123` |
