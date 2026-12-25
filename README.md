# Portal Jamaah + Mode TV — Aplikasi Masjid Pilot

Portal publik untuk jamaah dan layar TV masjid. Jamaah tidak login; konfigurasi dan konten
diisi melalui aplikasi admin DKM.

## Fitur

- Beranda: nama masjid, tanggal Masehi/Hijriah, shalat berikutnya + countdown,
  jadwal Imsak–Isya, poster 16:9, strip saldo, petugas Jumat, kajian terdekat.
- Kas publik aman: total, tiga pos dana, pemasukan/pengeluaran bulan ini,
  daftar `public_transactions`.
- Jadwal kajian/agenda dan petugas Jumat.
- Infaq: QRIS/rekening resmi dari config, tombol salin, form konfirmasi ke
  `pending_infaq` untuk diperiksa bendahara.
- Profil: alamat, Maps, WhatsApp humas, sejarah, struktur DKM, fasilitas.
- Mode gelap dan huruf besar.
- Mode TV di `?tv=1` atau `#/tv`: jam besar, countdown adzan/iqamah, poster,
  saldo, QR portal, running text, layar tenang, wake lock, burn-in shift,
  dan data terakhir dari localStorage.
- Jadwal shalat dihitung lokal metode Kemenag (Subuh 20°, Isya 18°,
  Ashar Syafi'i) dengan koreksi menit dari config.
- PWA manifest + service worker sederhana.

## Data dan fallback

Data dibaca dari Firestore project `aplikasi-masjid-pilot`, path
`mosques/masjid-pilot/...` sesuai `KONTRAK-DATA.md`. Bila env belum lengkap,
database kosong, offline, atau Rules belum membuka data publik, portal menampilkan
data contoh yang ditandai jelas. QRIS/rekening contoh sengaja kosong agar tidak ada
donasi salah tujuan.

Upload gambar bukti infaq dari jamaah belum tersedia (anti spam kuota):
form menerima link bukti https opsional maks 1000 huruf; bendahara tetap
memeriksa mutasi sebelum konfirmasi dicatat ke kas. Gambar yang diupload
pengurus dari HP di admin (foto/logo/QRIS/poster) disimpan sebagai data URI
di Firestore dan ditampilkan portal apa adanya.

## Menjalankan

```bash
npm install
cp .env.example .env.local
# isi VITE_FIREBASE_* di .env.local
npm run dev
```

Build produksi:

```bash
npm run build
```

Test logika murni (fitur, YouTube, Hijriah, shalat, agenda berulang, ICS):

```bash
npm test
npm run typecheck
```

## Flag fitur dan migrasi config lama

Semua flag `features` (poster, cashReport, fridayOfficers, studySchedule,
infaq, tvMode, youtube, dailyHadith, services, lostAndFound, feedback)
tersambung ke bagian, menu, tab, dan TV portal.

Config contoh lama menyimpan youtube/dailyHadith/services/lostAndFound/
feedback = `false` padahal portal menampilkan semuanya. Agar bagian itu
tidak hilang tiba-tiba: config tanpa `featuresVersion` memperlakukan
`false` pada lima flag tersebut sebagai hidup, sedangkan `false` pada
flag inti (yang contohnya `true`) dihormati sebagai pilihan admin.
Admin yang menyimpan pengaturan fitur wajib menulis `featuresVersion: 1`
bersama semua flag eksplisit; sejak itu semua `false` dihormati persis.
Flag yang tidak ada selalu dianggap hidup.

## Query dan indeks Firestore yang dibutuhkan

Portal membaca per bagian dengan `Promise.allSettled`: satu koleksi gagal
tidak menggugurkan config/bagian lain (fallback cache per bagian, pemberitahuan
"Sebagian belum termuat"). Query publik (semua di bawah `mosques/{mosqueId}`):

- `banners`: `mosqueId ==`, `isActive == true`, `orderBy sortOrder asc`, limit 10
- `events`: `mosqueId ==`, `isActive == true`, `orderBy startsAt asc`, limit 50
- `friday_officers`: `mosqueId ==`, `date >= hari ini (zona masjid)`,
  `orderBy date asc`, limit 8
- `public_transactions`: `mosqueId ==`, `status == 'posted'` saja,
  `orderBy date desc`, limit 50

Indeks komposit yang harus ada (di luar cakupan portal):
`banners(mosqueId, isActive, sortOrder)`,
`events(mosqueId, isActive, startsAt)`,
`friday_officers(mosqueId, date)`,
`public_transactions(mosqueId, status, date desc)`.
Tanpa indeks itu query terkait gagal dan bagiannya memakai cache/kosong.

URL tersimpan yang dibuka jamaah (link poster, Maps, bukti infaq) wajib
https; gambar boleh https atau data URI hasil upload admin. Transaksi
publik dibaca dengan whitelist field, tanpa nama donatur/bukti.

Total kas bulan ini mengikuti `dashboard_summary.monthKey`: bila bulan
sudah berganti, total bulan lama ditampilkan 0 sampai ada transaksi bulan
berjalan.

## Deploy dan App Check

Urutan deploy koordinator: **indexes dulu (tunggu Ready) → rules →
admin/portal → uji foto/video**. Portal baru tanpa composite index akan
gagal query per bagian (fallback cache/kosong).

App Check **belum** dipasang di portal dan **belum** ditegakkan rules untuk
`pending_infaq`. Aktifkan `request.app != null` di rules hanya sesudah
portal mengirim token App Check dan teruji di emulator; sebelumnya semua
infaq jamaah akan terblokir.

`.env.local` tidak boleh di-commit. Untuk hosting, isi `VITE_FIREBASE_*` dan
`VITE_MOSQUE_ID=masjid-pilot` sebagai environment variables.
