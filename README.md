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

Upload gambar bukti infaq belum tersedia karena Cloudinary belum disiapkan.
Form menerima link bukti opsional; bendahara tetap memeriksa mutasi sebelum
konfirmasi dicatat ke kas.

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

`.env.local` tidak boleh di-commit. Untuk hosting, isi `VITE_FIREBASE_*` dan
`VITE_MOSQUE_ID=masjid-pilot` sebagai environment variables.
